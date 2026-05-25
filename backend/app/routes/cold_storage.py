from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user
from datetime import datetime
from app.models import db, Pallet, PalletMovement, ColdStorageRoom, PackingOutput

bp = Blueprint('cold_storage', __name__, url_prefix='/api/cold-storage')


@bp.route('/receive-pallet', methods=['POST'])
@login_required
def receive_pallet():
    """
    Receive pallet into cold storage.
    Scans barcode, assigns room number, records movement.
    Also called by Packing page to transfer a pallet back to cold storage.
    """
    if current_user.role not in ['admin', 'operator', 'operator_ce', 'operator_packing']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    if not data.get('barcode') or not data.get('room_number'):
        return jsonify({'error': 'barcode and room_number are required'}), 400

    # Find pallet
    pallet = Pallet.query.filter_by(barcode=data['barcode']).first()
    if not pallet:
        return jsonify({'error': 'Pallet not found'}), 404

    # Validate room exists
    room = ColdStorageRoom.query.filter_by(room_number=data['room_number'], is_active=True).first()
    if not room:
        return jsonify({'error': 'Invalid cold storage room'}), 400

    # Check pallet status
    if pallet.status == 'consumed':
        return jsonify({'error': 'Pallet has been fully consumed'}), 400

    # Check capacity if room has a limit set
    if room.capacity_kg:
        current_pallets = Pallet.query.filter_by(
            status='in_cold_storage',
            current_location=f"cold_storage_room_{room.room_number}"
        ).all()
        current_outputs = PackingOutput.query.filter_by(
            status='in_cold_storage',
            current_location=f"cold_storage_room_{room.room_number}"
        ).all()
        current_weight = sum(p.current_weight_kg for p in current_pallets) + \
                         sum(o.weight_kg for o in current_outputs)
        if current_weight + pallet.current_weight_kg > room.capacity_kg:
            return jsonify({
                'error': f'Room {room.room_number} capacity exceeded. '
                         f'Available: {room.capacity_kg - current_weight} kg, '
                         f'Pallet weight: {pallet.current_weight_kg} kg'
            }), 400

    # Update pallet status and location
    old_location = pallet.current_location
    pallet.status = 'in_cold_storage'
    pallet.current_location = f"cold_storage_room_{room.room_number}"

    # Record movement
    movement = PalletMovement(
        pallet_id=pallet.id,
        from_location=old_location,
        to_location=pallet.current_location,
        movement_type='to_cold_storage',
        timestamp=datetime.utcnow(),
        operator_id=current_user.id,
        notes=data.get('notes')
    )

    db.session.add(movement)
    db.session.commit()

    return jsonify({
        'message': 'Pallet received into cold storage successfully',
        'pallet': {
            'id': pallet.id,
            'barcode': pallet.barcode,
            'combination_code': pallet.combination.code,
            'variety': pallet.combination.variety,
            'current_weight_kg': pallet.current_weight_kg,
            'status': pallet.status,
            'location': pallet.current_location
        }
    }), 200


@bp.route('/receive-output', methods=['POST'])
@login_required
def receive_output():
    """
    Receive packing output into cold storage.
    Handles output barcodes (P, S, SP, W) from packing batches.
    Also called by Packing page to transfer outputs to cold storage.
    """
    if current_user.role not in ['admin', 'operator', 'operator_ce', 'operator_packing']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    if not data.get('barcode') or not data.get('room_number'):
        return jsonify({'error': 'barcode and room_number are required'}), 400

    # Find output
    output = PackingOutput.query.filter_by(barcode=data['barcode']).first()
    if not output:
        return jsonify({'error': 'Output barcode not found'}), 404

    # Validate room exists
    room = ColdStorageRoom.query.filter_by(room_number=data['room_number'], is_active=True).first()
    if not room:
        return jsonify({'error': 'Invalid cold storage room'}), 400

    # Check capacity if room has a limit set
    if room.capacity_kg:
        current_pallets = Pallet.query.filter_by(
            status='in_cold_storage',
            current_location=f"cold_storage_room_{room.room_number}"
        ).all()
        current_outputs = PackingOutput.query.filter_by(
            status='in_cold_storage',
            current_location=f"cold_storage_room_{room.room_number}"
        ).all()
        current_weight = sum(p.current_weight_kg for p in current_pallets) + \
                         sum(o.weight_kg for o in current_outputs)
        if current_weight + output.weight_kg > room.capacity_kg:
            return jsonify({
                'error': f'Room {room.room_number} capacity exceeded. '
                         f'Available: {room.capacity_kg - current_weight} kg, '
                         f'Output weight: {output.weight_kg} kg'
            }), 400

    # Update output status and location
    output.status = 'in_cold_storage'
    output.current_location = f"cold_storage_room_{room.room_number}"

    db.session.commit()

    return jsonify({
        'message': 'Output received into cold storage successfully',
        'output': {
            'id': output.id,
            'barcode': output.barcode,
            'output_type': output.output_type,
            'weight_kg': output.weight_kg,
            'status': output.status,
            'location': output.current_location
        }
    }), 200


@bp.route('/inventory', methods=['GET'])
@login_required
def get_inventory():
    """Get cold storage inventory (optionally filtered by room) - includes both pallets and outputs"""
    room_number = request.args.get('room_number')

    # Query pallets
    pallet_query = Pallet.query.filter_by(status='in_cold_storage')
    if room_number:
        pallet_query = pallet_query.filter(Pallet.current_location == f"cold_storage_room_{room_number}")
    pallets = pallet_query.order_by(Pallet.harvest_date.asc()).all()

    # Query output barcodes
    output_query = PackingOutput.query.filter_by(status='in_cold_storage')
    if room_number:
        output_query = output_query.filter(PackingOutput.current_location == f"cold_storage_room_{room_number}")
    outputs = output_query.order_by(PackingOutput.created_at.desc()).all()

    # Group by room
    inventory = {}

    # Add pallets
    for pallet in pallets:
        room = pallet.current_location
        if room not in inventory:
            inventory[room] = {
                'room': room,
                'total_pallets': 0,
                'total_outputs': 0,
                'total_weight_kg': 0,
                'pallets': [],
                'outputs': []
            }

        inventory[room]['total_pallets'] += 1
        inventory[room]['total_weight_kg'] += pallet.current_weight_kg
        inventory[room]['pallets'].append({
            'barcode': pallet.barcode,
            'combination_code': pallet.combination.code,
            'variety': pallet.combination.variety,
            'lot_number': pallet.combination.lot_number,
            'harvest_date': pallet.harvest_date.strftime('%Y-%m-%d'),
            'current_weight_kg': pallet.current_weight_kg
        })

    # Add outputs
    for output in outputs:
        room = output.current_location
        if room not in inventory:
            inventory[room] = {
                'room': room,
                'total_pallets': 0,
                'total_outputs': 0,
                'total_weight_kg': 0,
                'pallets': [],
                'outputs': []
            }

        inventory[room]['total_outputs'] += 1
        inventory[room]['total_weight_kg'] += output.weight_kg
        inventory[room]['outputs'].append({
            'barcode': output.barcode,
            'output_type': output.output_type,
            'weight_kg': output.weight_kg,
            'unit_count': output.unit_count,
            'unit_type': output.unit_type,
            'batch_id': output.batch.unique_id if output.batch else None
        })

    return jsonify(list(inventory.values())), 200


@bp.route('/move-output-to-export', methods=['POST'])
@login_required
def move_output_to_export():
    """
    Move output barcode from cold storage to ready for export/sale status.
    """
    if current_user.role not in ['admin', 'operator', 'operator_ce']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    if not data.get('barcode'):
        return jsonify({'error': 'barcode is required'}), 400

    output = PackingOutput.query.filter_by(barcode=data['barcode']).first()
    if not output:
        return jsonify({'error': 'Output barcode not found'}), 404

    if output.status != 'in_cold_storage':
        return jsonify({'error': f'Output is not in cold storage (current status: {output.status})'}), 400

    # Update output status and location
    output.status = 'ready_for_export'
    output.current_location = 'export_warehouse'

    db.session.commit()

    return jsonify({
        'message': 'Output marked as ready for export successfully',
        'output': {
            'barcode': output.barcode,
            'output_type': output.output_type,
            'status': output.status,
            'location': output.current_location
        }
    }), 200


@bp.route('/move-pallet-to-export', methods=['POST'])
@login_required
def move_pallet_to_export():
    """
    Move pallet from cold storage to ready for export/sale status.
    """
    if current_user.role not in ['admin', 'operator', 'operator_ce']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    if not data.get('barcode'):
        return jsonify({'error': 'barcode is required'}), 400

    pallet = Pallet.query.filter_by(barcode=data['barcode']).first()
    if not pallet:
        return jsonify({'error': 'Pallet not found'}), 404

    if pallet.status != 'in_cold_storage':
        return jsonify({'error': f'Pallet is not in cold storage (current status: {pallet.status})'}), 400

    if pallet.current_weight_kg <= 0:
        return jsonify({'error': 'Pallet has no available weight'}), 400

    # Update pallet status and location
    pallet.status = 'ready_for_export'
    pallet.current_location = 'export_warehouse'

    # Record movement
    movement = PalletMovement(
        pallet_id=pallet.id,
        from_location=data.get('from_location', 'cold_storage'),
        to_location='export_warehouse',
        movement_type='export_preparation',
        operator_id=current_user.id,
        notes=f'Pallet marked as ready for export/sale'
    )
    db.session.add(movement)
    db.session.commit()

    return jsonify({
        'message': 'Pallet marked as ready for export successfully',
        'pallet': {
            'barcode': pallet.barcode,
            'combination_code': pallet.combination.code,
            'status': pallet.status,
            'location': pallet.current_location,
            'weight_kg': pallet.current_weight_kg
        }
    }), 200


@bp.route('/move-to-packing', methods=['POST'])
@login_required
def move_to_packing():
    """
    Move pallet from cold storage to packing area.
    Called by both ColdStorage page (operator_ce) and Packing page barcode scan (operator_packing).
    """
    if current_user.role not in ['admin', 'operator', 'operator_ce', 'operator_packing']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    if not data.get('barcode'):
        return jsonify({'error': 'barcode is required'}), 400

    pallet = Pallet.query.filter_by(barcode=data['barcode']).first()
    if not pallet:
        return jsonify({'error': 'Pallet not found'}), 404

    if pallet.status == 'consumed':
        return jsonify({'error': 'Pallet has been fully consumed'}), 400

    # Update pallet status and location
    old_location = pallet.current_location
    pallet.status = 'in_packing'
    pallet.current_location = 'packing_area'

    # Record movement
    movement = PalletMovement(
        pallet_id=pallet.id,
        from_location=old_location,
        to_location='packing_area',
        movement_type='to_packing',
        timestamp=datetime.utcnow(),
        operator_id=current_user.id,
        notes=data.get('notes')
    )

    db.session.add(movement)
    db.session.commit()

    return jsonify({
        'message': 'Pallet moved to packing area successfully',
        'pallet': {
            'barcode': pallet.barcode,
            'status': pallet.status,
            'location': pallet.current_location
        }
    }), 200


@bp.route('/return-from-packing', methods=['POST'])
@login_required
def return_from_packing():
    """
    Return pallet from packing area back to its previous location.
    Looks at the last movement record to determine where it came from.
    Called by Packing page Return button (operator_packing).
    """
    if current_user.role not in ['admin', 'operator', 'operator_ce', 'operator_packing']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    if not data.get('barcode'):
        return jsonify({'error': 'barcode is required'}), 400

    pallet = Pallet.query.filter_by(barcode=data['barcode']).first()
    if not pallet:
        return jsonify({'error': 'Pallet not found'}), 404

    if pallet.status != 'in_packing':
        return jsonify({'error': f'Pallet is not in packing area (current status: {pallet.status})'}), 400

    # Find the most recent 'to_packing' movement to determine origin before packing.
    # Filtering by movement_type='to_packing' is more reliable than taking the last
    # movement of any type, which could be a different event.
    last_to_packing = PalletMovement.query.filter_by(
        pallet_id=pallet.id,
        movement_type='to_packing'
    ).order_by(PalletMovement.timestamp.desc()).first()

    if last_to_packing and last_to_packing.from_location and \
            last_to_packing.from_location.startswith('cold_storage_room_'):
        # Return to the cold storage room it came from
        pallet.status = 'in_cold_storage'
        pallet.current_location = last_to_packing.from_location
        return_location = last_to_packing.from_location
        room_number = last_to_packing.from_location.replace('cold_storage_room_', '')
        display_location = f'Cold Storage Room {room_number}'
    else:
        # Pallet came directly from Receiving (never via cold storage)
        pallet.status = 'received'
        pallet.current_location = None
        return_location = 'receiving'
        display_location = 'Receiving Area'

    # Record the return movement
    movement = PalletMovement(
        pallet_id=pallet.id,
        from_location='packing_area',
        to_location=return_location,
        movement_type='return_from_packing',
        timestamp=datetime.utcnow(),
        operator_id=current_user.id,
        notes='Returned from packing area'
    )

    db.session.add(movement)
    db.session.commit()

    return jsonify({
        'message': f'✅ Pallet {pallet.barcode} returned to {display_location} successfully',
        'pallet': {
            'barcode': pallet.barcode,
            'status': pallet.status,
            'location': pallet.current_location,
            'display_location': display_location
        }
    }), 200


@bp.route('/movements/<string:barcode>', methods=['GET'])
@login_required
def get_pallet_movements(barcode):
    """Get movement history for a pallet"""
    pallet = Pallet.query.filter_by(barcode=barcode).first_or_404()

    movements = PalletMovement.query.filter_by(pallet_id=pallet.id).order_by(PalletMovement.timestamp.desc()).all()

    return jsonify([{
        'from_location': m.from_location,
        'to_location': m.to_location,
        'movement_type': m.movement_type,
        'timestamp': m.timestamp.strftime('%Y-%m-%d %H:%M:%S'),
        'operator': m.operator.username,
        'notes': m.notes
    } for m in movements]), 200
