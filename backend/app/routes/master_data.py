from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user
from app.models import db, CombinationCode, ColdStorageRoom, Pallet

bp = Blueprint('master_data', __name__, url_prefix='/api/master-data')


# ========== COMBINATION CODES ==========

@bp.route('/combination-codes', methods=['GET'])
@login_required
def get_combination_codes():
    """Get all combination codes"""
    codes = CombinationCode.query.filter_by(is_active=True).all()
    return jsonify([{
        'id': c.id,
        'code': c.code,
        'lot_number': c.lot_number,
        'flag_color': c.flag_color,
        'variety': c.variety
    } for c in codes]), 200


@bp.route('/combination-codes/<string:code>', methods=['GET'])
@login_required
def get_combination_code(code):
    """Get combination code by code string"""
    combo = CombinationCode.query.filter_by(code=code, is_active=True).first_or_404()
    return jsonify({
        'id': combo.id,
        'code': combo.code,
        'lot_number': combo.lot_number,
        'flag_color': combo.flag_color,
        'variety': combo.variety
    }), 200


@bp.route('/combination-codes', methods=['POST'])
@login_required
def create_combination_code():
    """Create new combination code (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    required_fields = ['code', 'lot_number', 'flag_color', 'variety']
    for field in required_fields:
        if not data.get(field):
            return jsonify({'error': f'{field} is required'}), 400

    # Check if code already exists
    if CombinationCode.query.filter_by(code=data['code']).first():
        return jsonify({'error': 'Combination code already exists'}), 409

    new_code = CombinationCode(
        code=data['code'],
        lot_number=data['lot_number'],
        flag_color=data['flag_color'],
        variety=data['variety']
    )

    db.session.add(new_code)
    db.session.commit()

    return jsonify({
        'message': 'Combination code created successfully',
        'code': {
            'id': new_code.id,
            'code': new_code.code,
            'lot_number': new_code.lot_number,
            'flag_color': new_code.flag_color,
            'variety': new_code.variety
        }
    }), 201


@bp.route('/combination-codes/<int:code_id>', methods=['PUT'])
@login_required
def update_combination_code(code_id):
    """Update combination code (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    combo = CombinationCode.query.get_or_404(code_id)
    data = request.get_json()

    if 'lot_number' in data:
        combo.lot_number = data['lot_number']
    if 'flag_color' in data:
        combo.flag_color = data['flag_color']
    if 'variety' in data:
        combo.variety = data['variety']

    db.session.commit()

    return jsonify({'message': 'Combination code updated successfully'}), 200


@bp.route('/combination-codes/<int:code_id>', methods=['DELETE'])
@login_required
def delete_combination_code(code_id):
    """Delete (deactivate) combination code (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    combo = CombinationCode.query.get_or_404(code_id)

    active_pallets = Pallet.query.filter(
        Pallet.combination_id == combo.id,
        Pallet.status.notin_(['exported', 'consumed'])
    ).count()

    if active_pallets > 0:
        force = request.args.get('force') == 'true'
        if not force:
            return jsonify({
                'error': f'This combination code has {active_pallets} active pallet(s). Pass ?force=true to deactivate anyway.'
            }), 409

    combo.is_active = False
    db.session.commit()

    return jsonify({'message': 'Combination code deleted successfully'}), 200


# ========== COLD STORAGE ROOMS ==========

@bp.route('/cold-storage-rooms', methods=['GET'])
@login_required
def get_cold_storage_rooms():
    """Get all cold storage rooms"""
    rooms = ColdStorageRoom.query.filter_by(is_active=True).all()
    return jsonify([{
        'id': r.id,
        'room_number': r.room_number,
        'room_name': r.room_name,
        'capacity_kg': r.capacity_kg
    } for r in rooms]), 200


@bp.route('/cold-storage-rooms', methods=['POST'])
@login_required
def create_cold_storage_room():
    """Create new cold storage room (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    if not data.get('room_number'):
        return jsonify({'error': 'room_number is required'}), 400

    if ColdStorageRoom.query.filter_by(room_number=data['room_number']).first():
        return jsonify({'error': 'Room number already exists'}), 409

    new_room = ColdStorageRoom(
        room_number=data['room_number'],
        room_name=data.get('room_name'),
        capacity_kg=data.get('capacity_kg')
    )

    db.session.add(new_room)
    db.session.commit()

    return jsonify({
        'message': 'Cold storage room created successfully',
        'room': {
            'id': new_room.id,
            'room_number': new_room.room_number,
            'room_name': new_room.room_name
        }
    }), 201


@bp.route('/cold-storage-rooms/<int:room_id>', methods=['PUT'])
@login_required
def update_cold_storage_room(room_id):
    """Update cold storage room (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    room = ColdStorageRoom.query.get_or_404(room_id)
    data = request.get_json()

    if 'room_name' in data:
        room.room_name = data['room_name']
    if 'capacity_kg' in data:
        room.capacity_kg = data['capacity_kg']

    db.session.commit()

    return jsonify({'message': 'Cold storage room updated successfully'}), 200


@bp.route('/cold-storage-rooms/<int:room_id>', methods=['DELETE'])
@login_required
def delete_cold_storage_room(room_id):
    """Delete (deactivate) cold storage room (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    room = ColdStorageRoom.query.get_or_404(room_id)
    room.is_active = False
    db.session.commit()

    return jsonify({'message': 'Cold storage room deleted successfully'}), 200
