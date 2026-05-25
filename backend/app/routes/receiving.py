from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user
from datetime import datetime
from app.models import db, Pallet, CombinationCode
from app.utils.barcode_generator import generate_pallet_barcode

bp = Blueprint('receiving', __name__, url_prefix='/api/receiving')


@bp.route('/pallets', methods=['POST'])
@login_required
def create_pallet():
    """
    Create new pallet at receiving.
    Generates pallet barcode and stores all receiving data.
    """
    if current_user.role not in ['admin', 'operator', 'operator_receiving']:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    # Required fields
    required_fields = ['combination_code', 'harvest_date', 'receiving_time',
                      'box_type', 'box_count', 'weight_kg', 'responsible_employee']

    for field in required_fields:
        if field not in data:
            return jsonify({'error': f'{field} is required'}), 400

    # Validate combination code
    combo = CombinationCode.query.filter_by(code=data['combination_code'], is_active=True).first()
    if not combo:
        return jsonify({'error': 'Invalid combination code'}), 400

    # Parse dates and times
    try:
        harvest_date = datetime.strptime(data['harvest_date'], '%Y-%m-%d').date()
        receiving_time = datetime.strptime(data['receiving_time'], '%H:%M').time()
    except ValueError as e:
        return jsonify({'error': f'Invalid date/time format: {str(e)}'}), 400

    # Validate box type
    if data['box_type'] not in ['3kg', '500g_punnet']:
        return jsonify({'error': 'Invalid box_type. Must be "3kg" or "500g_punnet"'}), 400

    # Generate barcode
    barcode = generate_pallet_barcode(
        combination_code=combo.code,
        harvest_date=harvest_date,
        employee_no=data['responsible_employee'],
        receiving_time=receiving_time,
        weight_kg=data['weight_kg']
    )

    # Check if barcode already exists (collision detection)
    if Pallet.query.filter_by(barcode=barcode).first():
        return jsonify({'error': 'Barcode collision detected. Please retry or adjust input.'}), 409

    # Create pallet record
    pallet = Pallet(
        barcode=barcode,
        combination_code_id=combo.id,
        harvest_date=harvest_date,
        receiving_time=receiving_time,
        box_type=data['box_type'],
        box_count=data['box_count'],
        initial_weight_kg=data['weight_kg'],
        current_weight_kg=data['weight_kg'],
        responsible_employee=data['responsible_employee'],
        quality_odor=data.get('quality_odor'),
        quality_color=data.get('quality_color'),
        quality_insects=data.get('quality_insects'),
        quality_other=data.get('quality_other'),
        status='received',
        created_by=current_user.id
    )

    db.session.add(pallet)
    db.session.commit()

    return jsonify({
        'message': 'Pallet created successfully',
        'pallet': {
            'id': pallet.id,
            'barcode': pallet.barcode,
            'combination_code': combo.code,
            'lot_number': combo.lot_number,
            'variety': combo.variety,
            'harvest_date': harvest_date.strftime('%Y-%m-%d'),
            'weight_kg': pallet.current_weight_kg,
            'status': pallet.status
        }
    }), 201


@bp.route('/pallets', methods=['GET'])
@login_required
def get_pallets():
    """Get all pallets with optional filters"""
    # Query parameters for filtering
    combination_code = request.args.get('combination_code')
    lot_number = request.args.get('lot_number')
    status = request.args.get('status')
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')

    query = Pallet.query

    # Apply filters
    if combination_code:
        combo = CombinationCode.query.filter_by(code=combination_code).first()
        if combo:
            query = query.filter_by(combination_code_id=combo.id)

    if lot_number:
        combo_ids = [c.id for c in CombinationCode.query.filter_by(lot_number=int(lot_number)).all()]
        query = query.filter(Pallet.combination_code_id.in_(combo_ids))

    if status:
        query = query.filter_by(status=status)

    if start_date:
        start = datetime.strptime(start_date, '%Y-%m-%d').date()
        query = query.filter(Pallet.harvest_date >= start)

    if end_date:
        end = datetime.strptime(end_date, '%Y-%m-%d').date()
        query = query.filter(Pallet.harvest_date <= end)

    pallets = query.order_by(Pallet.created_at.desc()).all()

    return jsonify([{
        'id': p.id,
        'barcode': p.barcode,
        'combination_code': p.combination.code,
        'lot_number': p.combination.lot_number,
        'variety': p.combination.variety,
        'harvest_date': p.harvest_date.strftime('%Y-%m-%d'),
        'initial_weight_kg': p.initial_weight_kg,
        'current_weight_kg': p.current_weight_kg,
        'status': p.status,
        'current_location': p.current_location,
        'box_type': p.box_type,
        'box_count': p.box_count,
        'created_at': p.created_at.isoformat()
    } for p in pallets]), 200


@bp.route('/pallets/<string:barcode>', methods=['GET'])
@login_required
def get_pallet_by_barcode(barcode):
    """Get pallet details by barcode (for scanner lookup)"""
    pallet = Pallet.query.filter_by(barcode=barcode).first_or_404()

    return jsonify({
        'id': pallet.id,
        'barcode': pallet.barcode,
        'combination_code': pallet.combination.code,
        'lot_number': pallet.combination.lot_number,
        'flag_color': pallet.combination.flag_color,
        'variety': pallet.combination.variety,
        'harvest_date': pallet.harvest_date.strftime('%Y-%m-%d'),
        'receiving_time': pallet.receiving_time.strftime('%H:%M'),
        'box_type': pallet.box_type,
        'box_count': pallet.box_count,
        'initial_weight_kg': pallet.initial_weight_kg,
        'current_weight_kg': pallet.current_weight_kg,
        'status': pallet.status,
        'current_location': pallet.current_location,
        'quality_odor': pallet.quality_odor,
        'quality_color': pallet.quality_color,
        'quality_insects': pallet.quality_insects,
        'quality_other': pallet.quality_other,
        'responsible_employee': pallet.responsible_employee
    }), 200


@bp.route('/pallets/<int:pallet_id>', methods=['PUT'])
@login_required
def update_pallet(pallet_id):
    """Update pallet details (Admin/Operator only)"""
    if current_user.role not in ['admin', 'operator', 'operator_receiving']:
        return jsonify({'error': 'Unauthorized'}), 403

    pallet = Pallet.query.get_or_404(pallet_id)
    data = request.get_json()

    # Allow updating quality fields and current weight
    if 'quality_odor' in data:
        pallet.quality_odor = data['quality_odor']
    if 'quality_color' in data:
        pallet.quality_color = data['quality_color']
    if 'quality_insects' in data:
        pallet.quality_insects = data['quality_insects']
    if 'quality_other' in data:
        pallet.quality_other = data['quality_other']
    if 'current_weight_kg' in data:
        pallet.current_weight_kg = data['current_weight_kg']

    db.session.commit()

    return jsonify({'message': 'Pallet updated successfully'}), 200
