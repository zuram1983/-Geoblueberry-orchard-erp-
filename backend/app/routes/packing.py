from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user
from datetime import datetime
from sqlalchemy import func, extract
from app.models import db, Pallet, PackingBatch, PackingBatchInput, PackingOutput
from app.utils.barcode_generator import (
    generate_output_barcode,
    derive_combo_list,
    generate_batch_unique_id
)

bp = Blueprint('packing', __name__, url_prefix='/api/packing')


def get_next_batch_sequence(year):
    """Get next sequential batch ID for the year"""
    last_batch = PackingBatch.query.filter(
        extract('year', PackingBatch.packing_date) == year
    ).order_by(PackingBatch.unique_id.desc()).first()

    if not last_batch:
        return 1

    # Extract sequence from unique_id (format: 000001)
    try:
        last_sequence = int(last_batch.unique_id)
        return last_sequence + 1
    except ValueError:
        return 1


@bp.route('/batches', methods=['POST'])
@login_required
def create_packing_batch():
    """
    Create new packing batch with inputs and outputs.
    Supports mixing multiple pallets.
    """
    if current_user.role not in ['admin', 'operator', 'operator_packing']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    # Validate required fields
    required_fields = ['packing_date', 'packing_time', 'responsible_employee', 'inputs', 'outputs']
    for field in required_fields:
        if field not in data:
            return jsonify({'error': f'{field} is required'}), 400

    if not data['inputs'] or not data['outputs']:
        return jsonify({'error': 'At least one input and one output required'}), 400

    # Parse date and time
    try:
        packing_date = datetime.strptime(data['packing_date'], '%Y-%m-%d').date()
        packing_time = datetime.strptime(data['packing_time'], '%H:%M').time()
    except ValueError as e:
        return jsonify({'error': f'Invalid date/time format: {str(e)}'}), 400

    # Validate and process inputs
    input_pallets = []
    total_input_kg = 0
    combo_codes = []

    for inp in data['inputs']:
        if 'barcode' not in inp or 'used_kg' not in inp:
            return jsonify({'error': 'Each input must have barcode and used_kg'}), 400

        pallet = Pallet.query.filter_by(barcode=inp['barcode']).with_for_update().first()
        if not pallet:
            return jsonify({'error': f"Pallet {inp['barcode']} not found"}), 404

        if pallet.current_weight_kg < inp['used_kg']:
            return jsonify({'error': f"Pallet {inp['barcode']} has insufficient weight"}), 400

        input_pallets.append({
            'pallet': pallet,
            'used_kg': inp['used_kg']
        })
        total_input_kg += inp['used_kg']
        combo_codes.append(pallet.combination.code)

    # Validate outputs
    total_output_kg = 0
    for output in data['outputs']:
        if 'output_type' not in output or 'weight_kg' not in output:
            return jsonify({'error': 'Each output must have output_type and weight_kg'}), 400

        if output['output_type'] not in ['P', 'S', 'SP', 'W']:
            return jsonify({'error': 'Invalid output_type. Must be P, S, SP, or W'}), 400

        # Validate unit requirements
        if output['output_type'] in ['P', 'SP']:
            if 'unit_count' not in output or 'unit_type' not in output:
                return jsonify({'error': f"{output['output_type']} outputs require unit_count and unit_type"}), 400
            if output['unit_type'] not in ['CL', 'CT', 'PN']:
                return jsonify({'error': 'unit_type must be CL, CT, or PN'}), 400

        total_output_kg += output['weight_kg']

    # Reconciliation check
    if total_input_kg != total_output_kg:
        return jsonify({
            'error': f'Input/Output mismatch: {total_input_kg}kg input vs {total_output_kg}kg output. Difference: {total_input_kg - total_output_kg}kg'
        }), 400

    # Generate batch unique ID
    year = packing_date.year
    sequence = get_next_batch_sequence(year)
    batch_unique_id = generate_batch_unique_id(year, sequence)

    # Derive combo list
    combo_list = derive_combo_list(combo_codes)

    # Create packing batch
    batch = PackingBatch(
        unique_id=batch_unique_id,
        packing_date=packing_date,
        packing_time=packing_time,
        responsible_employee=data['responsible_employee'],
        combo_list=combo_list,
        total_input_kg=total_input_kg,
        total_output_kg=total_output_kg,
        reconciled=True,
        created_by=current_user.id
    )

    db.session.add(batch)
    db.session.flush()  # Get batch.id

    # Create batch inputs and update pallets
    for inp in input_pallets:
        batch_input = PackingBatchInput(
            batch_id=batch.id,
            pallet_id=inp['pallet'].id,
            used_kg=inp['used_kg']
        )
        db.session.add(batch_input)

        # Update pallet weight
        inp['pallet'].current_weight_kg -= inp['used_kg']

        # If fully consumed, update status
        if inp['pallet'].current_weight_kg <= 0:
            inp['pallet'].status = 'consumed'
            inp['pallet'].current_location = 'consumed'

    # Create outputs and generate barcodes
    output_records = []
    for output in data['outputs']:
        # Determine unit parameters
        unit_count = output.get('unit_count', 0)
        unit_type = output.get('unit_type', 'NA')

        # Generate output barcode
        output_barcode = generate_output_barcode(
            output_type=output['output_type'],
            batch_unique_id=batch_unique_id,
            combo_list=combo_list,
            packing_date=packing_date,
            employee_no=data['responsible_employee'],
            packing_time=packing_time,
            weight_kg=output['weight_kg'],
            unit_count=unit_count,
            unit_type=unit_type
        )

        packing_output = PackingOutput(
            batch_id=batch.id,
            barcode=output_barcode,
            output_type=output['output_type'],
            weight_kg=output['weight_kg'],
            unit_count=unit_count if output['output_type'] in ['P', 'SP', 'W'] else None,
            unit_type=unit_type
        )

        db.session.add(packing_output)
        output_records.append({
            'barcode': output_barcode,
            'output_type': output['output_type'],
            'weight_kg': output['weight_kg'],
            'unit_count': unit_count,
            'unit_type': unit_type,
            'status': 'ready',
            'current_location': None
        })

    db.session.commit()

    return jsonify({
        'message': 'Packing batch created successfully',
        'batch': {
            'unique_id': batch_unique_id,
            'packing_date': packing_date.strftime('%Y-%m-%d'),
            'combo_list': combo_list,
            'total_input_kg': total_input_kg,
            'total_output_kg': total_output_kg,
            'outputs': output_records
        }
    }), 201


@bp.route('/batches', methods=['GET'])
@login_required
def get_packing_batches():
    """Get all packing batches with optional filters"""
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')

    query = PackingBatch.query

    if start_date:
        start = datetime.strptime(start_date, '%Y-%m-%d').date()
        query = query.filter(PackingBatch.packing_date >= start)

    if end_date:
        end = datetime.strptime(end_date, '%Y-%m-%d').date()
        query = query.filter(PackingBatch.packing_date <= end)

    batches = query.order_by(PackingBatch.packing_date.desc()).all()

    return jsonify([{
        'id': b.id,
        'unique_id': b.unique_id,
        'packing_date': b.packing_date.strftime('%Y-%m-%d'),
        'packing_time': b.packing_time.strftime('%H:%M'),
        'combo_list': b.combo_list,
        'total_input_kg': b.total_input_kg,
        'total_output_kg': b.total_output_kg,
        'reconciled': b.reconciled
    } for b in batches]), 200


@bp.route('/batches/<string:unique_id>', methods=['GET'])
@login_required
def get_packing_batch(unique_id):
    """Get detailed packing batch information"""
    batch = PackingBatch.query.filter_by(unique_id=unique_id).first_or_404()

    # Get inputs
    inputs = []
    for inp in batch.inputs:
        inputs.append({
            'pallet_barcode': inp.pallet.barcode,
            'combination_code': inp.pallet.combination.code,
            'variety': inp.pallet.combination.variety,
            'lot_number': inp.pallet.combination.lot_number,
            'harvest_date': inp.pallet.harvest_date.strftime('%Y-%m-%d'),
            'used_kg': inp.used_kg
        })

    # Get outputs
    outputs = []
    for out in batch.outputs:
        outputs.append({
            'barcode': out.barcode,
            'output_type': out.output_type,
            'weight_kg': out.weight_kg,
            'unit_count': out.unit_count,
            'unit_type': out.unit_type,
            'status': out.status,
            'current_location': out.current_location
        })

    return jsonify({
        'unique_id': batch.unique_id,
        'packing_date': batch.packing_date.strftime('%Y-%m-%d'),
        'packing_time': batch.packing_time.strftime('%H:%M'),
        'responsible_employee': batch.responsible_employee,
        'combo_list': batch.combo_list,
        'total_input_kg': batch.total_input_kg,
        'total_output_kg': batch.total_output_kg,
        'reconciled': batch.reconciled,
        'inputs': inputs,
        'outputs': outputs
    }), 200


@bp.route('/outputs/<string:barcode>', methods=['GET'])
@login_required
def get_output_by_barcode(barcode):
    """
    Get output details by barcode.
    Shows full traceability: output → batch → input pallets → lot/variety/harvest
    """
    output = PackingOutput.query.filter_by(barcode=barcode).first_or_404()
    batch = output.batch

    # Get all input pallets
    source_pallets = []
    for inp in batch.inputs:
        source_pallets.append({
            'pallet_barcode': inp.pallet.barcode,
            'combination_code': inp.pallet.combination.code,
            'lot_number': inp.pallet.combination.lot_number,
            'variety': inp.pallet.combination.variety,
            'harvest_date': inp.pallet.harvest_date.strftime('%Y-%m-%d'),
            'used_kg': inp.used_kg
        })

    return jsonify({
        'output_barcode': output.barcode,
        'output_type': output.output_type,
        'weight_kg': output.weight_kg,
        'unit_count': output.unit_count,
        'unit_type': output.unit_type,
        'status': output.status,
        'current_location': output.current_location,
        'batch': {
            'unique_id': batch.unique_id,
            'packing_date': batch.packing_date.strftime('%Y-%m-%d'),
            'packing_time': batch.packing_time.strftime('%H:%M'),
            'combo_list': batch.combo_list,
            'total_input_kg': batch.total_input_kg
        },
        'source_pallets': source_pallets
    }), 200


@bp.route('/outputs/<string:barcode>', methods=['DELETE'])
@login_required
def delete_output(barcode):
    """
    Delete an output from a batch.
    Only allowed if output status is 'ready' (not transferred to cold storage or shipped).
    Updates batch totals, reconciliation status, and restores weights to input pallets proportionally.
    """
    if current_user.role not in ['admin', 'operator', 'operator_packing']:
        return jsonify({'error': 'Unauthorized'}), 403

    output = PackingOutput.query.filter_by(barcode=barcode).first_or_404()
    batch = output.batch

    # Check if output can be deleted (only if status is 'ready')
    if output.status and output.status != 'ready':
        return jsonify({
            'error': f'Cannot delete output with status "{output.status}". Only outputs with status "ready" can be deleted.'
        }), 400

    # Store weight before deletion
    deleted_weight = output.weight_kg

    # Restore weights to input pallets proportionally
    # Each input pallet gets back weight proportional to what it contributed
    if batch.total_input_kg > 0:
        for batch_input in batch.inputs:
            # Calculate proportion of this input pallet's contribution
            proportion = batch_input.used_kg / batch.total_input_kg

            # Calculate weight to restore to this pallet
            restore_weight = deleted_weight * proportion

            # Add weight back to the pallet
            batch_input.pallet.current_weight_kg += restore_weight

            # If pallet was marked as consumed but now has weight, update status
            if batch_input.pallet.status == 'consumed' and batch_input.pallet.current_weight_kg > 0:
                batch_input.pallet.status = 'in_packing'
                batch_input.pallet.current_location = 'packing'

    # Delete the output
    db.session.delete(output)

    # Update batch total_output_kg
    batch.total_output_kg -= deleted_weight

    # Update reconciliation status
    batch.reconciled = (batch.total_input_kg == batch.total_output_kg)

    db.session.commit()

    return jsonify({
        'message': f'Output {barcode} deleted successfully. Weights restored to input pallets.',
        'batch_unique_id': batch.unique_id,
        'new_total_output_kg': batch.total_output_kg,
        'reconciled': batch.reconciled,
        'restored_weight_kg': deleted_weight
    }), 200
