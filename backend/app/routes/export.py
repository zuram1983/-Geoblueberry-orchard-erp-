from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user
from datetime import datetime
from sqlalchemy import func, extract
from app.models import db, Pallet, PackingOutput, PackingBatch, ExportBatch, ExportBatchPalletInput, ExportBatchOutputInput, ExportOutput
from app.utils.barcode_generator import (
    generate_export_output_barcode,
    derive_combo_list,
    generate_export_batch_id
)

bp = Blueprint('export', __name__, url_prefix='/api/export')


def get_next_export_sequence(year):
    """Get next sequential export batch ID for the year"""
    last_batch = ExportBatch.query.filter(
        extract('year', ExportBatch.export_date) == year
    ).order_by(ExportBatch.unique_id.desc()).first()

    if not last_batch:
        return 1

    # Extract sequence from unique_id (format: EXP-YYMM-NNNNNN)
    try:
        # Get last 6 digits
        last_sequence = int(last_batch.unique_id.split('-')[-1])
        return last_sequence + 1
    except (ValueError, IndexError):
        return 1


@bp.route('/batches', methods=['POST'])
@login_required
def create_export_batch():
    """
    Create new export batch with pallet and/or output inputs.
    Supports mixing pallets and packing outputs.
    """
    if current_user.role not in ['admin', 'operator', 'operator_ce']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    # Validate required fields
    required_fields = ['export_date', 'export_time', 'responsible_employee', 'outputs']
    for field in required_fields:
        if field not in data:
            return jsonify({'error': f'{field} is required'}), 400

    # At least one input type required
    pallet_inputs = data.get('pallet_inputs', [])
    output_inputs = data.get('output_inputs', [])

    if not pallet_inputs and not output_inputs:
        return jsonify({'error': 'At least one pallet or output input is required'}), 400

    if not data['outputs']:
        return jsonify({'error': 'At least one export output is required'}), 400

    # Parse date and time
    try:
        export_date = datetime.strptime(data['export_date'], '%Y-%m-%d').date()
        export_time = datetime.strptime(data['export_time'], '%H:%M').time()
    except ValueError as e:
        return jsonify({'error': f'Invalid date/time format: {str(e)}'}), 400

    # Validate and process pallet inputs
    validated_pallet_inputs = []
    total_input_kg = 0
    combo_codes = []

    for inp in pallet_inputs:
        if 'barcode' not in inp or 'used_kg' not in inp:
            return jsonify({'error': 'Each pallet input must have barcode and used_kg'}), 400

        pallet = Pallet.query.filter_by(barcode=inp['barcode']).with_for_update().first()
        if not pallet:
            return jsonify({'error': f"Pallet {inp['barcode']} not found"}), 404

        if pallet.status != 'ready_for_export':
            return jsonify({'error': f"Pallet {inp['barcode']} is not ready for export (status: {pallet.status})"}), 400

        if pallet.current_weight_kg < inp['used_kg']:
            return jsonify({'error': f"Pallet {inp['barcode']} has insufficient weight"}), 400

        validated_pallet_inputs.append({
            'pallet': pallet,
            'used_kg': inp['used_kg']
        })
        total_input_kg += inp['used_kg']
        combo_codes.append(pallet.combination.code)

    # Validate and process packing output inputs
    validated_output_inputs = []

    for inp in output_inputs:
        if 'barcode' not in inp or 'used_kg' not in inp:
            return jsonify({'error': 'Each output input must have barcode and used_kg'}), 400

        output = PackingOutput.query.filter_by(barcode=inp['barcode']).with_for_update().first()
        if not output:
            return jsonify({'error': f"Output {inp['barcode']} not found"}), 404

        if output.status != 'ready_for_export':
            return jsonify({'error': f"Output {inp['barcode']} is not ready for export (status: {output.status})"}), 400

        if output.weight_kg < inp['used_kg']:
            return jsonify({'error': f"Output {inp['barcode']} has insufficient weight"}), 400

        validated_output_inputs.append({
            'output': output,
            'used_kg': inp['used_kg']
        })
        total_input_kg += inp['used_kg']

        # Get combo codes from source batch
        if output.batch:
            combo_codes.append(output.batch.combo_list)

    # Validate export outputs
    total_output_kg = 0
    for output in data['outputs']:
        if 'output_type' not in output or 'weight_kg' not in output:
            return jsonify({'error': 'Each export output must have output_type and weight_kg'}), 400

        if output['output_type'] not in ['CARTON', 'PALLET', 'CONTAINER']:
            return jsonify({'error': 'Invalid output_type. Must be CARTON, PALLET, or CONTAINER'}), 400

        total_output_kg += output['weight_kg']

    # Reconciliation check
    if total_input_kg != total_output_kg:
        return jsonify({
            'error': f'Input/Output mismatch: {total_input_kg}kg input vs {total_output_kg}kg output. Difference: {total_input_kg - total_output_kg}kg'
        }), 400

    # Generate export batch unique ID
    year = export_date.year
    month = export_date.month
    sequence = get_next_export_sequence(year)
    batch_unique_id = generate_export_batch_id(year, month, sequence)

    # Derive combo list
    combo_list = derive_combo_list(combo_codes)

    # Create export batch
    batch = ExportBatch(
        unique_id=batch_unique_id,
        export_date=export_date,
        export_time=export_time,
        responsible_employee=data['responsible_employee'],
        combo_list=combo_list,
        total_input_kg=total_input_kg,
        total_output_kg=total_output_kg,
        reconciled=True,
        destination=data.get('destination'),
        container_number=data.get('container_number'),
        notes=data.get('notes'),
        created_by=current_user.id
    )

    db.session.add(batch)
    db.session.flush()  # Get batch.id

    # Create pallet inputs and update pallets
    for inp in validated_pallet_inputs:
        batch_input = ExportBatchPalletInput(
            batch_id=batch.id,
            pallet_id=inp['pallet'].id,
            used_kg=inp['used_kg']
        )
        db.session.add(batch_input)

        # Update pallet weight
        inp['pallet'].current_weight_kg -= inp['used_kg']

        # If fully consumed, update status
        if inp['pallet'].current_weight_kg <= 0:
            inp['pallet'].status = 'exported'
            inp['pallet'].current_location = 'exported'

    # Create output inputs and update packing outputs
    for inp in validated_output_inputs:
        batch_input = ExportBatchOutputInput(
            batch_id=batch.id,
            output_id=inp['output'].id,
            used_kg=inp['used_kg']
        )
        db.session.add(batch_input)

        # Update output weight
        inp['output'].weight_kg -= inp['used_kg']

        # If fully consumed, update status
        if inp['output'].weight_kg <= 0:
            inp['output'].status = 'exported'
            inp['output'].current_location = 'exported'

    # Create export outputs and generate barcodes
    output_records = []
    for output in data['outputs']:
        # Determine unit parameters
        unit_count = output.get('unit_count', 0)
        unit_type = output.get('unit_type', 'NA')

        # Generate export output barcode
        output_barcode = generate_export_output_barcode(
            batch_id=batch_unique_id,
            combo_list=combo_list,
            export_date=export_date,
            employee_no=data['responsible_employee'],
            export_time=export_time,
            weight_kg=output['weight_kg'],
            unit_count=unit_count,
            unit_type=unit_type
        )

        export_output = ExportOutput(
            batch_id=batch.id,
            barcode=output_barcode,
            output_type=output['output_type'],
            weight_kg=output['weight_kg'],
            unit_count=unit_count,
            unit_type=unit_type
        )

        db.session.add(export_output)
        output_records.append({
            'barcode': output_barcode,
            'output_type': output['output_type'],
            'weight_kg': output['weight_kg'],
            'unit_count': unit_count,
            'unit_type': unit_type,
            'status': 'ready_to_ship'
        })

    db.session.commit()

    return jsonify({
        'message': 'Export batch created successfully',
        'batch': {
            'unique_id': batch_unique_id,
            'export_date': export_date.strftime('%Y-%m-%d'),
            'combo_list': combo_list,
            'total_input_kg': total_input_kg,
            'total_output_kg': total_output_kg,
            'destination': batch.destination,
            'container_number': batch.container_number,
            'outputs': output_records
        }
    }), 201


@bp.route('/available-items', methods=['GET'])
@login_required
def get_available_items():
    """Get all pallets and outputs ready for export"""
    # Get pallets ready for export
    pallets = Pallet.query.filter(
        Pallet.status == 'ready_for_export',
        Pallet.current_weight_kg > 0
    ).order_by(Pallet.harvest_date.desc()).all()

    # Get packing outputs ready for export
    outputs = PackingOutput.query.filter_by(
        status='ready_for_export'
    ).order_by(PackingOutput.created_at.desc()).all()

    available_pallets = []
    for pallet in pallets:
        available_pallets.append({
            'id': pallet.id,
            'item_type': 'pallet',
            'barcode': pallet.barcode,
            'current_weight_kg': pallet.current_weight_kg,
            'combination_code': pallet.combination.code,
            'variety': pallet.combination.variety,
            'lot_number': pallet.combination.lot_number,
            'harvest_date': pallet.harvest_date.strftime('%Y-%m-%d'),
            'current_location': pallet.current_location
        })

    available_outputs = []
    for output in outputs:
        available_outputs.append({
            'id': output.id,
            'item_type': 'output',
            'barcode': output.barcode,
            'output_type': output.output_type,
            'weight_kg': output.weight_kg,
            'unit_count': output.unit_count,
            'unit_type': output.unit_type,
            'batch_id': output.batch.unique_id if output.batch else None,
            'combo_list': output.batch.combo_list if output.batch else None,
            'current_location': output.current_location
        })

    return jsonify({
        'pallets': available_pallets,
        'outputs': available_outputs
    }), 200


@bp.route('/return-to-cold-storage', methods=['POST'])
@login_required
def return_to_cold_storage():
    """Return pallet or output back to cold storage from ready_for_export status"""
    if current_user.role not in ['admin', 'operator', 'operator_ce']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()
    barcode = data.get('barcode')
    item_type = data.get('item_type')  # 'pallet' or 'output'

    if not barcode or not item_type:
        return jsonify({'error': 'Barcode and item_type are required'}), 400

    try:
        if item_type == 'pallet':
            pallet = Pallet.query.filter_by(barcode=barcode).first_or_404()
            if pallet.status != 'ready_for_export':
                return jsonify({'error': f'Pallet is not ready for export (status: {pallet.status})'}), 400

            pallet.status = 'in_cold_storage'
            db.session.commit()

            return jsonify({
                'message': f'Pallet {barcode} returned to cold storage',
                'barcode': barcode,
                'status': pallet.status
            }), 200

        elif item_type == 'output':
            output = PackingOutput.query.filter_by(barcode=barcode).first_or_404()
            if output.status != 'ready_for_export':
                return jsonify({'error': f'Output is not ready for export (status: {output.status})'}), 400

            output.status = 'in_cold_storage'
            db.session.commit()

            return jsonify({
                'message': f'Output {barcode} returned to cold storage',
                'barcode': barcode,
                'status': output.status
            }), 200

        else:
            return jsonify({'error': 'Invalid item_type. Must be "pallet" or "output"'}), 400

    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@bp.route('/batches', methods=['GET'])
@login_required
def get_export_batches():
    """Get all export batches with optional filters"""
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')

    query = ExportBatch.query

    if start_date:
        start = datetime.strptime(start_date, '%Y-%m-%d').date()
        query = query.filter(ExportBatch.export_date >= start)

    if end_date:
        end = datetime.strptime(end_date, '%Y-%m-%d').date()
        query = query.filter(ExportBatch.export_date <= end)

    batches = query.order_by(ExportBatch.export_date.desc()).all()

    return jsonify([{
        'id': b.id,
        'unique_id': b.unique_id,
        'export_date': b.export_date.strftime('%Y-%m-%d'),
        'export_time': b.export_time.strftime('%H:%M'),
        'combo_list': b.combo_list,
        'total_input_kg': b.total_input_kg,
        'total_output_kg': b.total_output_kg,
        'reconciled': b.reconciled,
        'destination': b.destination,
        'container_number': b.container_number
    } for b in batches]), 200


@bp.route('/batches/<string:unique_id>', methods=['GET'])
@login_required
def get_export_batch(unique_id):
    """Get detailed export batch information"""
    batch = ExportBatch.query.filter_by(unique_id=unique_id).first_or_404()

    # Get pallet inputs
    pallet_inputs = []
    for inp in batch.pallet_inputs:
        pallet_inputs.append({
            'pallet_barcode': inp.pallet.barcode,
            'combination_code': inp.pallet.combination.code,
            'variety': inp.pallet.combination.variety,
            'lot_number': inp.pallet.combination.lot_number,
            'harvest_date': inp.pallet.harvest_date.strftime('%Y-%m-%d'),
            'used_kg': inp.used_kg
        })

    # Get output inputs (packing outputs)
    output_inputs = []
    for inp in batch.output_inputs:
        output_inputs.append({
            'output_barcode': inp.output.barcode,
            'output_type': inp.output.output_type,
            'weight_kg': inp.used_kg,
            'unit_count': inp.output.unit_count,
            'unit_type': inp.output.unit_type,
            'source_batch': inp.output.batch.unique_id if inp.output.batch else None
        })

    # Get export outputs
    outputs = []
    for out in batch.export_outputs:
        outputs.append({
            'barcode': out.barcode,
            'output_type': out.output_type,
            'weight_kg': out.weight_kg,
            'unit_count': out.unit_count,
            'unit_type': out.unit_type,
            'status': out.status,
            'shipped_date': out.shipped_date.strftime('%Y-%m-%d') if out.shipped_date else None
        })

    return jsonify({
        'unique_id': batch.unique_id,
        'export_date': batch.export_date.strftime('%Y-%m-%d'),
        'export_time': batch.export_time.strftime('%H:%M'),
        'responsible_employee': batch.responsible_employee,
        'combo_list': batch.combo_list,
        'total_input_kg': batch.total_input_kg,
        'total_output_kg': batch.total_output_kg,
        'reconciled': batch.reconciled,
        'destination': batch.destination,
        'container_number': batch.container_number,
        'notes': batch.notes,
        'pallet_inputs': pallet_inputs,
        'output_inputs': output_inputs,
        'outputs': outputs
    }), 200


@bp.route('/outputs/<string:barcode>', methods=['GET'])
@login_required
def get_export_output_by_barcode(barcode):
    """
    Get export output details by barcode.
    Shows full traceability: export output → batch → inputs → source pallets/batches
    """
    export_output = ExportOutput.query.filter_by(barcode=barcode).first_or_404()
    batch = export_output.batch

    # Get all pallet inputs
    source_pallets = []
    for inp in batch.pallet_inputs:
        source_pallets.append({
            'input_type': 'direct_pallet',
            'pallet_barcode': inp.pallet.barcode,
            'combination_code': inp.pallet.combination.code,
            'lot_number': inp.pallet.combination.lot_number,
            'variety': inp.pallet.combination.variety,
            'harvest_date': inp.pallet.harvest_date.strftime('%Y-%m-%d'),
            'used_kg': inp.used_kg
        })

    # Get all output inputs and trace to their source pallets
    for inp in batch.output_inputs:
        packing_output = inp.output
        packing_batch = packing_output.batch

        if packing_batch:
            # Get source pallets from the packing batch
            for packing_inp in packing_batch.inputs:
                source_pallets.append({
                    'input_type': 'via_packing_output',
                    'packing_output_barcode': packing_output.barcode,
                    'packing_batch_id': packing_batch.unique_id,
                    'pallet_barcode': packing_inp.pallet.barcode,
                    'combination_code': packing_inp.pallet.combination.code,
                    'lot_number': packing_inp.pallet.combination.lot_number,
                    'variety': packing_inp.pallet.combination.variety,
                    'harvest_date': packing_inp.pallet.harvest_date.strftime('%Y-%m-%d'),
                    'used_kg': packing_inp.used_kg
                })

    return jsonify({
        'export_output_barcode': export_output.barcode,
        'output_type': export_output.output_type,
        'weight_kg': export_output.weight_kg,
        'unit_count': export_output.unit_count,
        'unit_type': export_output.unit_type,
        'status': export_output.status,
        'batch': {
            'unique_id': batch.unique_id,
            'export_date': batch.export_date.strftime('%Y-%m-%d'),
            'export_time': batch.export_time.strftime('%H:%M'),
            'combo_list': batch.combo_list,
            'total_input_kg': batch.total_input_kg,
            'destination': batch.destination,
            'container_number': batch.container_number
        },
        'source_pallets': source_pallets
    }), 200


@bp.route('/outputs/<string:barcode>', methods=['DELETE'])
@login_required
def delete_export_output(barcode):
    """
    Delete an export output from a batch.
    Only allowed if output status is 'ready_to_ship' (not shipped yet).
    Updates batch totals and restores weights/status to input items.
    """
    if current_user.role not in ['admin', 'operator', 'operator_ce']:
        return jsonify({'error': 'Unauthorized'}), 403

    export_output = ExportOutput.query.filter_by(barcode=barcode).first_or_404()
    batch = export_output.batch

    # Check if output can be deleted (only if status is 'ready_to_ship')
    if export_output.status and export_output.status != 'ready_to_ship':
        return jsonify({
            'error': f'Cannot delete export output with status "{export_output.status}". Only outputs with status "ready_to_ship" can be deleted.'
        }), 400

    # Store weight before deletion
    deleted_weight = export_output.weight_kg

    # Restore weights to pallet inputs proportionally
    if batch.total_input_kg > 0:
        for batch_input in batch.pallet_inputs:
            # Calculate proportion of this pallet's contribution
            proportion = batch_input.used_kg / batch.total_input_kg

            # Calculate weight to restore to this pallet
            restore_weight = deleted_weight * proportion

            # Add weight back to the pallet
            batch_input.pallet.current_weight_kg += restore_weight

            # If pallet was marked as exported but now has weight, update status
            if batch_input.pallet.status == 'exported' and batch_input.pallet.current_weight_kg > 0:
                batch_input.pallet.status = 'ready_for_export'
                batch_input.pallet.current_location = 'export_warehouse'

        # Restore status to output inputs (packing outputs)
        for batch_input in batch.output_inputs:
            batch_input.output.status = 'ready_for_export'
            batch_input.output.current_location = 'export_warehouse'

    # Delete the export output
    db.session.delete(export_output)

    # Update batch total_output_kg
    batch.total_output_kg -= deleted_weight

    # Update reconciliation status
    batch.reconciled = (batch.total_input_kg == batch.total_output_kg)

    db.session.commit()

    return jsonify({
        'message': f'Export output {barcode} deleted successfully. Weights and status restored to input items.',
        'batch_unique_id': batch.unique_id,
        'new_total_output_kg': batch.total_output_kg,
        'reconciled': batch.reconciled,
        'restored_weight_kg': deleted_weight
    }), 200
