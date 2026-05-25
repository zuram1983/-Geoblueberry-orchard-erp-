from flask import Blueprint, request, jsonify
from flask_login import login_user, logout_user, login_required, current_user
from app.models import db, User

bp = Blueprint('auth', __name__, url_prefix='/api/auth')


@bp.route('/login', methods=['POST'])
def login():
    """User login endpoint"""
    data = request.get_json()

    if not data or not data.get('username') or not data.get('password'):
        return jsonify({'error': 'Username and password required'}), 400

    user = User.query.filter_by(username=data['username']).first()

    if not user or not user.check_password(data['password']):
        return jsonify({'error': 'Invalid username or password'}), 401

    if not user.is_active:
        return jsonify({'error': 'Account is inactive'}), 403

    login_user(user, remember=True)

    return jsonify({
        'message': 'Login successful',
        'user': {
            'id': user.id,
            'username': user.username,
            'name': f"{user.employee_name} {user.employee_surname}",
            'internal_number': user.internal_number,
            'role': user.role
        }
    }), 200


@bp.route('/logout', methods=['POST'])
@login_required
def logout():
    """User logout endpoint"""
    logout_user()
    return jsonify({'message': 'Logout successful'}), 200


@bp.route('/me', methods=['GET'])
@login_required
def get_current_user():
    """Get current authenticated user"""
    return jsonify({
        'id': current_user.id,
        'username': current_user.username,
        'name': f"{current_user.employee_name} {current_user.employee_surname}",
        'internal_number': current_user.internal_number,
        'role': current_user.role
    }), 200


@bp.route('/operators', methods=['GET'])
@login_required
def get_operators():
    """Get active users for employee dropdowns (any logged-in user)"""
    users = User.query.filter_by(is_active=True).order_by(User.internal_number).all()
    return jsonify([{
        'internal_number': u.internal_number,
        'name': f"{u.employee_name} {u.employee_surname}"
    } for u in users]), 200


@bp.route('/users', methods=['GET'])
@login_required
def get_users():
    """Get all users (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    users = User.query.all()
    return jsonify([{
        'id': u.id,
        'username': u.username,
        'name': f"{u.employee_name} {u.employee_surname}",
        'employee_name': u.employee_name,
        'employee_surname': u.employee_surname,
        'employee_id': u.employee_id,
        'internal_number': u.internal_number,
        'role': u.role,
        'is_active': u.is_active
    } for u in users]), 200


@bp.route('/users', methods=['POST'])
@login_required
def create_user():
    """Create new user (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()

    required_fields = ['username', 'password', 'employee_name', 'employee_surname',
                      'employee_id', 'internal_number', 'role']

    for field in required_fields:
        if not data.get(field):
            return jsonify({'error': f'{field} is required'}), 400

    if len(data['password']) < 8:
        return jsonify({'error': 'Password must be at least 8 characters'}), 400

    if data['role'] not in ['admin', 'operator', 'operator_receiving', 'operator_packing', 'operator_ce', 'user']:
        return jsonify({'error': 'Invalid role'}), 400

    # Check for existing username or employee_id
    if User.query.filter_by(username=data['username']).first():
        return jsonify({'error': 'Username already exists'}), 409

    if User.query.filter_by(employee_id=data['employee_id']).first():
        return jsonify({'error': 'Employee ID already exists'}), 409

    if User.query.filter_by(internal_number=data['internal_number']).first():
        return jsonify({'error': 'Internal number already exists'}), 409

    new_user = User(
        username=data['username'],
        employee_name=data['employee_name'],
        employee_surname=data['employee_surname'],
        employee_id=data['employee_id'],
        internal_number=data['internal_number'],
        role=data['role']
    )
    new_user.set_password(data['password'])

    db.session.add(new_user)
    db.session.commit()

    return jsonify({
        'message': 'User created successfully',
        'user': {
            'id': new_user.id,
            'username': new_user.username,
            'name': f"{new_user.employee_name} {new_user.employee_surname}",
            'internal_number': new_user.internal_number,
            'role': new_user.role
        }
    }), 201


@bp.route('/users/<int:user_id>', methods=['PUT'])
@login_required
def update_user(user_id):
    """Update user (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    user = User.query.get_or_404(user_id)
    data = request.get_json()

    # Update allowed fields
    if 'employee_name' in data:
        user.employee_name = data['employee_name']
    if 'employee_surname' in data:
        user.employee_surname = data['employee_surname']
    if 'role' in data and data['role'] in ['admin', 'operator', 'operator_receiving', 'operator_packing', 'operator_ce', 'user']:
        user.role = data['role']
    if 'is_active' in data:
        user.is_active = data['is_active']
    if 'password' in data and data['password']:
        if len(data['password']) < 8:
            return jsonify({'error': 'Password must be at least 8 characters'}), 400
        user.set_password(data['password'])

    db.session.commit()

    return jsonify({'message': 'User updated successfully'}), 200


@bp.route('/users/<int:user_id>', methods=['DELETE'])
@login_required
def delete_user(user_id):
    """Delete user (Admin only)"""
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    if user_id == current_user.id:
        return jsonify({'error': 'Cannot delete your own account'}), 400

    user = User.query.get_or_404(user_id)
    db.session.delete(user)
    db.session.commit()

    return jsonify({'message': 'User deleted successfully'}), 200
