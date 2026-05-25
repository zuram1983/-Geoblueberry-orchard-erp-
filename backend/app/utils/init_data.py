"""Initialize default data for the system"""
import secrets
import string
from app.models import db, User, CombinationCode, ColdStorageRoom


def initialize_default_data():
    """Initialize default admin user, combination codes, and cold storage rooms"""

    # Check if admin exists
    if not User.query.filter_by(username='admin').first():
        # Generate a secure random password
        alphabet = string.ascii_letters + string.digits
        generated_password = ''.join(secrets.choice(alphabet) for _ in range(16))

        admin = User(
            username='admin',
            employee_name='System',
            employee_surname='Administrator',
            employee_id='ADMIN001',
            internal_number=1,
            role='admin',
            is_active=True
        )
        admin.set_password(generated_password)
        db.session.add(admin)
        print("=" * 60)
        print("[OK] Default admin user created")
        print(f"  Username: admin")
        print(f"  Password: {generated_password}")
        print("  >>> SAVE THIS PASSWORD! It will not be shown again. <<<")
        print("=" * 60)

    # Initialize combination codes from requirements
    default_combinations = [
        {'code': 'R1', 'lot_number': 2, 'flag_color': 'Red', 'variety': 'Miss Alice May'},
        {'code': 'Y2', 'lot_number': 2, 'flag_color': 'Yellow', 'variety': 'Blue Ribbon'},
        {'code': 'G3', 'lot_number': 2, 'flag_color': 'Green', 'variety': 'Top Shelf'},
        {'code': 'B4', 'lot_number': 1, 'flag_color': 'Blue', 'variety': 'Miss Jakie'},
        {'code': 'B5', 'lot_number': 4, 'flag_color': 'Black', 'variety': 'Blue Ribbon 2'},
        {'code': 'W6', 'lot_number': 2, 'flag_color': 'White', 'variety': 'Miss Alice May 2'},
        {'code': 'O7', 'lot_number': 3, 'flag_color': 'Orange', 'variety': 'Suzie Blue'},
        {'code': 'V8', 'lot_number': 3, 'flag_color': 'Violet', 'variety': 'Seqoya Crunch'},
        {'code': 'P9', 'lot_number': 4, 'flag_color': 'Pink', 'variety': 'Valor'},
    ]

    for combo_data in default_combinations:
        if not CombinationCode.query.filter_by(code=combo_data['code']).first():
            combo = CombinationCode(**combo_data)
            db.session.add(combo)

    # Initialize some default cold storage rooms
    default_rooms = [
        {'room_number': '1', 'room_name': 'Cold Storage Room 1', 'capacity_kg': 5000},
        {'room_number': '2', 'room_name': 'Cold Storage Room 2', 'capacity_kg': 5000},
        {'room_number': '3', 'room_name': 'Cold Storage Room 3', 'capacity_kg': 5000},
    ]

    for room_data in default_rooms:
        if not ColdStorageRoom.query.filter_by(room_number=room_data['room_number']).first():
            room = ColdStorageRoom(**room_data)
            db.session.add(room)

    db.session.commit()
    print("[OK] Default combination codes and cold storage rooms initialized")
