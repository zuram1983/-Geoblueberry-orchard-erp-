from flask import Blueprint, request, jsonify, send_file
from flask_login import login_required
from datetime import datetime
import csv
import io
from app.models import (
    db, Pallet, PackingBatch, PackingOutput, CombinationCode,
    ExportBatch, ExportBatchPalletInput, ExportBatchOutputInput, ExportOutput
)

bp = Blueprint('reports', __name__, url_prefix='/api/reports')


@bp.route('/pallet-receiving', methods=['GET'])
@login_required
def pallet_receiving_report():
    """
    Pallet receiving report with filters.
    Export to CSV.
    """
    # Query parameters
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')
    combination_code = request.args.get('combination_code')
    lot_number = request.args.get('lot_number')
    variety = request.args.get('variety')
    format_type = request.args.get('format', 'json')  # json or csv

    query = Pallet.query

    # Apply filters
    if start_date:
        start = datetime.strptime(start_date, '%Y-%m-%d').date()
        query = query.filter(Pallet.harvest_date >= start)

    if end_date:
        end = datetime.strptime(end_date, '%Y-%m-%d').date()
        query = query.filter(Pallet.harvest_date <= end)

    if combination_code:
        combo = CombinationCode.query.filter_by(code=combination_code).first()
        if combo:
            query = query.filter_by(combination_code_id=combo.id)

    if lot_number:
        combo_ids = [c.id for c in CombinationCode.query.filter_by(lot_number=int(lot_number)).all()]
        query = query.filter(Pallet.combination_code_id.in_(combo_ids))

    if variety:
        combo_ids = [c.id for c in CombinationCode.query.filter(CombinationCode.variety.ilike(f'%{variety}%')).all()]
        query = query.filter(Pallet.combination_code_id.in_(combo_ids))

    pallets = query.order_by(Pallet.harvest_date.desc()).all()

    # Build data
    data = []
    for p in pallets:
        data.append({
            'barcode': p.barcode,
            'combination_code': p.combination.code,
            'lot_number': p.combination.lot_number,
            'variety': p.combination.variety,
            'harvest_date': p.harvest_date.strftime('%Y-%m-%d'),
            'receiving_time': p.receiving_time.strftime('%H:%M'),
            'box_type': p.box_type,
            'box_count': p.box_count,
            'initial_weight_kg': p.initial_weight_kg,
            'current_weight_kg': p.current_weight_kg,
            'status': p.status,
            'current_location': p.current_location or 'N/A',
            'responsible_employee': p.responsible_employee
        })

    # Return as JSON or CSV
    if format_type == 'csv':
        return export_to_csv(data, 'pallet_receiving_report.csv')
    else:
        return jsonify(data), 200


@bp.route('/cold-storage-inventory', methods=['GET'])
@login_required
def cold_storage_inventory_report():
    """Cold storage inventory report by room"""
    room_number = request.args.get('room_number')
    format_type = request.args.get('format', 'json')

    query = Pallet.query.filter_by(status='in_cold_storage')

    if room_number:
        query = query.filter(Pallet.current_location == f"cold_storage_room_{room_number}")

    pallets = query.order_by(Pallet.harvest_date.asc()).all()

    data = []
    for p in pallets:
        data.append({
            'barcode': p.barcode,
            'combination_code': p.combination.code,
            'lot_number': p.combination.lot_number,
            'variety': p.combination.variety,
            'harvest_date': p.harvest_date.strftime('%Y-%m-%d'),
            'current_weight_kg': p.current_weight_kg,
            'location': p.current_location
        })

    if format_type == 'csv':
        return export_to_csv(data, 'cold_storage_inventory.csv')
    else:
        return jsonify(data), 200


@bp.route('/packing-batches', methods=['GET'])
@login_required
def packing_batches_report():
    """Packing batch report with inputs and outputs"""
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')
    format_type = request.args.get('format', 'json')

    query = PackingBatch.query

    if start_date:
        start = datetime.strptime(start_date, '%Y-%m-%d').date()
        query = query.filter(PackingBatch.packing_date >= start)

    if end_date:
        end = datetime.strptime(end_date, '%Y-%m-%d').date()
        query = query.filter(PackingBatch.packing_date <= end)

    batches = query.order_by(PackingBatch.packing_date.desc()).all()

    data = []
    for b in batches:
        # Get input details
        input_barcodes = ', '.join([inp.pallet.barcode for inp in b.inputs])

        # Get output details
        output_barcodes = ', '.join([out.barcode for out in b.outputs])

        data.append({
            'batch_unique_id': b.unique_id,
            'packing_date': b.packing_date.strftime('%Y-%m-%d'),
            'packing_time': b.packing_time.strftime('%H:%M'),
            'combo_list': b.combo_list,
            'total_input_kg': b.total_input_kg,
            'total_output_kg': b.total_output_kg,
            'input_pallets': input_barcodes,
            'output_barcodes': output_barcodes,
            'responsible_employee': b.responsible_employee
        })

    if format_type == 'csv':
        return export_to_csv(data, 'packing_batches_report.csv')
    else:
        return jsonify(data), 200


@bp.route('/output-traceability', methods=['GET'])
@login_required
def output_traceability_report():
    """
    Output traceability report.
    Shows: output barcode → batch → source pallets → lot/variety/harvest
    """
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')
    output_type = request.args.get('output_type')
    format_type = request.args.get('format', 'json')

    query = PackingOutput.query.join(PackingBatch)

    if start_date:
        start = datetime.strptime(start_date, '%Y-%m-%d').date()
        query = query.filter(PackingBatch.packing_date >= start)

    if end_date:
        end = datetime.strptime(end_date, '%Y-%m-%d').date()
        query = query.filter(PackingBatch.packing_date <= end)

    if output_type:
        query = query.filter(PackingOutput.output_type == output_type.upper())

    outputs = query.order_by(PackingBatch.packing_date.desc()).all()

    data = []
    for out in outputs:
        batch = out.batch

        # Get all source pallets for this output
        for inp in batch.inputs:
            data.append({
                'output_barcode': out.barcode,
                'output_type': out.output_type,
                'output_weight_kg': out.weight_kg,
                'batch_unique_id': batch.unique_id,
                'packing_date': batch.packing_date.strftime('%Y-%m-%d'),
                'source_pallet_barcode': inp.pallet.barcode,
                'source_combination_code': inp.pallet.combination.code,
                'source_lot_number': inp.pallet.combination.lot_number,
                'source_variety': inp.pallet.combination.variety,
                'source_harvest_date': inp.pallet.harvest_date.strftime('%Y-%m-%d'),
                'used_kg': inp.used_kg
            })

    if format_type == 'csv':
        return export_to_csv(data, 'output_traceability_report.csv')
    else:
        return jsonify(data), 200


@bp.route('/waste', methods=['GET'])
@login_required
def waste_report():
    """Waste report filtered by date range"""
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')
    format_type = request.args.get('format', 'json')

    query = PackingOutput.query.filter_by(output_type='W').join(PackingBatch)

    if start_date:
        start = datetime.strptime(start_date, '%Y-%m-%d').date()
        query = query.filter(PackingBatch.packing_date >= start)

    if end_date:
        end = datetime.strptime(end_date, '%Y-%m-%d').date()
        query = query.filter(PackingBatch.packing_date <= end)

    waste_outputs = query.order_by(PackingBatch.packing_date.desc()).all()

    data = []
    for out in waste_outputs:
        batch = out.batch

        # Get source info
        varieties = set([inp.pallet.combination.variety for inp in batch.inputs])
        lots = set([inp.pallet.combination.lot_number for inp in batch.inputs])

        data.append({
            'waste_barcode': out.barcode,
            'packing_date': batch.packing_date.strftime('%Y-%m-%d'),
            'weight_kg': out.weight_kg,
            'batch_unique_id': batch.unique_id,
            'source_varieties': ', '.join(varieties),
            'source_lots': ', '.join([str(l) for l in lots]),
            'combo_list': batch.combo_list
        })

    if format_type == 'csv':
        return export_to_csv(data, 'waste_report.csv')
    else:
        return jsonify(data), 200


@bp.route('/traceability', methods=['GET'])
@login_required
def traceability_report():
    """
    Full traceability report: Receiving → Packing → Export.
    Returns two lists: detail rows (one per packing output) and summary rows (one per pallet).
    date_filter: 'receiving' | 'packing' | 'export'
    """
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')
    date_filter = request.args.get('date_filter', 'receiving')

    # Parse dates
    start = datetime.strptime(start_date, '%Y-%m-%d').date() if start_date else None
    end = datetime.strptime(end_date, '%Y-%m-%d').date() if end_date else None

    # ── Load pallets matching date filter ──
    pallet_query = Pallet.query
    if date_filter == 'receiving':
        if start:
            pallet_query = pallet_query.filter(Pallet.harvest_date >= start)
        if end:
            pallet_query = pallet_query.filter(Pallet.harvest_date <= end)

    pallets = pallet_query.order_by(Pallet.harvest_date.desc()).all()

    # For packing/export date filters we'll filter later per row
    detail_rows = []
    summary_rows = []

    for pallet in pallets:
        combo = pallet.combination
        received_kg = pallet.initial_weight_kg
        remaining_kg = pallet.current_weight_kg

        # Track per-pallet weight accumulators for summary
        total_packed_kg = 0
        total_exported_kg = 0
        total_in_storage_kg = 0
        pallet_had_any_row = False

        # ── Path 1: Pallet → Packing → Export ──
        for batch_input in pallet.batch_inputs:
            batch = batch_input.batch

            # Packing date filter
            if date_filter == 'packing':
                if start and batch.packing_date < start:
                    continue
                if end and batch.packing_date > end:
                    continue

            used_in_packing = batch_input.used_kg
            total_packed_kg += used_in_packing

            for pack_out in batch.outputs:
                # Check if this packing output was exported
                export_links = ExportBatchOutputInput.query.filter_by(output_id=pack_out.id).all()

                if export_links:
                    for link in export_links:
                        exp_batch = link.batch

                        # Export date filter
                        if date_filter == 'export':
                            if start and exp_batch.export_date < start:
                                continue
                            if end and exp_batch.export_date > end:
                                continue

                        # One export output per export batch (outputs belong to batch)
                        exp_outputs = list(exp_batch.export_outputs)
                        exp_out_barcode = exp_outputs[0].barcode if exp_outputs else ''
                        exp_out_kg = link.used_kg
                        total_exported_kg += exp_out_kg

                        detail_rows.append({
                            'receiving_barcode': pallet.barcode,
                            'receiving_date': pallet.harvest_date.strftime('%Y-%m-%d'),
                            'variety': combo.variety,
                            'lot_number': combo.lot_number,
                            'received_kg': received_kg,
                            'packing_date': batch.packing_date.strftime('%Y-%m-%d'),
                            'packing_batch_id': batch.unique_id,
                            'packing_kg_used': used_in_packing,
                            'packing_output_barcode': pack_out.barcode,
                            'packing_output_type': pack_out.output_type,
                            'packing_output_kg': pack_out.weight_kg,
                            'export_date': exp_batch.export_date.strftime('%Y-%m-%d'),
                            'export_batch_id': exp_batch.unique_id,
                            'export_output_barcode': exp_out_barcode,
                            'export_kg': exp_out_kg,
                        })
                        pallet_had_any_row = True
                else:
                    # Packing output not yet exported — still in storage
                    total_in_storage_kg += pack_out.weight_kg

                    if date_filter != 'export':
                        detail_rows.append({
                            'receiving_barcode': pallet.barcode,
                            'receiving_date': pallet.harvest_date.strftime('%Y-%m-%d'),
                            'variety': combo.variety,
                            'lot_number': combo.lot_number,
                            'received_kg': received_kg,
                            'packing_date': batch.packing_date.strftime('%Y-%m-%d'),
                            'packing_batch_id': batch.unique_id,
                            'packing_kg_used': used_in_packing,
                            'packing_output_barcode': pack_out.barcode,
                            'packing_output_type': pack_out.output_type,
                            'packing_output_kg': pack_out.weight_kg,
                            'export_date': '',
                            'export_batch_id': '',
                            'export_output_barcode': '',
                            'export_kg': '',
                        })
                        pallet_had_any_row = True

        # ── Path 2: Pallet exported directly (no packing) ──
        direct_exports = ExportBatchPalletInput.query.filter_by(pallet_id=pallet.id).all()
        for link in direct_exports:
            exp_batch = link.batch

            if date_filter == 'export':
                if start and exp_batch.export_date < start:
                    continue
                if end and exp_batch.export_date > end:
                    continue

            exp_outputs = list(exp_batch.export_outputs)
            exp_out_barcode = exp_outputs[0].barcode if exp_outputs else ''
            total_exported_kg += link.used_kg

            detail_rows.append({
                'receiving_barcode': pallet.barcode,
                'receiving_date': pallet.harvest_date.strftime('%Y-%m-%d'),
                'variety': combo.variety,
                'lot_number': combo.lot_number,
                'received_kg': received_kg,
                'packing_date': '',
                'packing_batch_id': '',
                'packing_kg_used': '',
                'packing_output_barcode': '',
                'packing_output_type': '',
                'packing_output_kg': '',
                'export_date': exp_batch.export_date.strftime('%Y-%m-%d'),
                'export_batch_id': exp_batch.unique_id,
                'export_output_barcode': exp_out_barcode,
                'export_kg': link.used_kg,
            })
            pallet_had_any_row = True

        # ── Path 3: Pallet not packed and not exported yet ──
        if not pallet_had_any_row and date_filter == 'receiving':
            detail_rows.append({
                'receiving_barcode': pallet.barcode,
                'receiving_date': pallet.harvest_date.strftime('%Y-%m-%d'),
                'variety': combo.variety,
                'lot_number': combo.lot_number,
                'received_kg': received_kg,
                'packing_date': '',
                'packing_batch_id': '',
                'packing_kg_used': '',
                'packing_output_barcode': '',
                'packing_output_type': '',
                'packing_output_kg': '',
                'export_date': '',
                'export_batch_id': '',
                'export_output_barcode': '',
                'export_kg': '',
            })

        # ── Summary row ──
        summary_rows.append({
            'receiving_barcode': pallet.barcode,
            'receiving_date': pallet.harvest_date.strftime('%Y-%m-%d'),
            'variety': combo.variety,
            'lot_number': combo.lot_number,
            'received_kg': received_kg,
            'packed_kg': total_packed_kg,
            'remaining_unpacked_kg': remaining_kg,
            'exported_kg': total_exported_kg,
            'in_storage_kg': total_in_storage_kg,
            'check': 'OK' if (total_packed_kg + remaining_kg) == received_kg else 'MISMATCH',
        })

    return jsonify({'detail': detail_rows, 'summary': summary_rows}), 200


REPORT_FIELDS = {
    'pallet_receiving_report.csv': [
        'barcode', 'combination_code', 'lot_number', 'variety',
        'harvest_date', 'receiving_time', 'box_type', 'box_count',
        'initial_weight_kg', 'current_weight_kg', 'status',
        'current_location', 'responsible_employee'
    ],
    'cold_storage_inventory.csv': [
        'barcode', 'combination_code', 'lot_number', 'variety',
        'harvest_date', 'current_weight_kg', 'location'
    ],
    'packing_batches_report.csv': [
        'batch_unique_id', 'packing_date', 'packing_time', 'combo_list',
        'total_input_kg', 'total_output_kg', 'input_pallets',
        'output_barcodes', 'responsible_employee'
    ],
    'output_traceability_report.csv': [
        'output_barcode', 'output_type', 'output_weight_kg',
        'batch_unique_id', 'packing_date', 'source_pallet_barcode',
        'source_combination_code', 'source_lot_number', 'source_variety',
        'source_harvest_date', 'used_kg'
    ],
    'waste_report.csv': [
        'waste_barcode', 'packing_date', 'weight_kg', 'batch_unique_id',
        'source_varieties', 'source_lots', 'combo_list'
    ],
}


def export_to_csv(data, filename):
    """Helper function to export data to CSV"""
    if not data:
        return jsonify({'error': 'No data to export'}), 404

    fieldnames = REPORT_FIELDS.get(filename, list(data[0].keys()))

    # Create CSV in memory
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    writer.writerows(data)

    # Create response
    output.seek(0)
    return send_file(
        io.BytesIO(output.getvalue().encode('utf-8')),
        mimetype='text/csv',
        as_attachment=True,
        download_name=filename
    )
