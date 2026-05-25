from flask_sqlalchemy import SQLAlchemy
from flask_login import UserMixin
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash

db = SQLAlchemy()

class User(UserMixin, db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    employee_name = db.Column(db.String(100), nullable=False)
    employee_surname = db.Column(db.String(100), nullable=False)
    employee_id = db.Column(db.String(50), unique=True, nullable=False)
    internal_number = db.Column(db.Integer, unique=True, nullable=False)
    role = db.Column(db.String(20), nullable=False)  # admin, operator, user
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    is_active = db.Column(db.Boolean, default=True)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def __repr__(self):
        return f'<User {self.username} ({self.role})>'


class CombinationCode(db.Model):
    __tablename__ = 'combination_codes'

    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(10), unique=True, nullable=False)
    lot_number = db.Column(db.Integer, nullable=False)
    flag_color = db.Column(db.String(50), nullable=False)
    variety = db.Column(db.String(100), nullable=False)
    is_active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # Relationships
    pallets = db.relationship('Pallet', back_populates='combination', lazy='dynamic')

    def __repr__(self):
        return f'<CombinationCode {self.code} - Lot {self.lot_number} - {self.variety}>'


class Pallet(db.Model):
    __tablename__ = 'pallets'

    id = db.Column(db.Integer, primary_key=True)
    barcode = db.Column(db.String(100), unique=True, nullable=False, index=True)
    combination_code_id = db.Column(db.Integer, db.ForeignKey('combination_codes.id'), nullable=False)
    harvest_date = db.Column(db.Date, nullable=False)
    receiving_time = db.Column(db.Time, nullable=False)
    box_type = db.Column(db.String(50), nullable=False)  # '3kg' or '500g_punnet'
    box_count = db.Column(db.Integer, nullable=False)
    initial_weight_kg = db.Column(db.Integer, nullable=False)
    current_weight_kg = db.Column(db.Integer, nullable=False)
    responsible_employee = db.Column(db.Integer, db.ForeignKey('users.internal_number'), nullable=False)

    # Quality assessment
    quality_odor = db.Column(db.String(50))
    quality_color = db.Column(db.String(50))
    quality_insects = db.Column(db.String(50))
    quality_other = db.Column(db.Text)

    # Status tracking
    status = db.Column(db.String(20), default='received')  # received, in_cold_storage, in_packing, ready_for_export, exported, consumed
    current_location = db.Column(db.String(100))  # cold_storage_room_X or packing_area

    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    created_by = db.Column(db.Integer, db.ForeignKey('users.id'))

    # Relationships
    combination = db.relationship('CombinationCode', back_populates='pallets')
    employee = db.relationship('User', foreign_keys=[responsible_employee])
    creator = db.relationship('User', foreign_keys=[created_by])
    movements = db.relationship('PalletMovement', back_populates='pallet', lazy='dynamic')
    batch_inputs = db.relationship('PackingBatchInput', back_populates='pallet', lazy='dynamic')

    def __repr__(self):
        return f'<Pallet {self.barcode} - {self.current_weight_kg}kg>'


class PalletMovement(db.Model):
    __tablename__ = 'pallet_movements'

    id = db.Column(db.Integer, primary_key=True)
    pallet_id = db.Column(db.Integer, db.ForeignKey('pallets.id'), nullable=False)
    from_location = db.Column(db.String(100))
    to_location = db.Column(db.String(100), nullable=False)
    movement_type = db.Column(db.String(50), nullable=False)  # to_cold_storage, to_packing, consumed
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    operator_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    notes = db.Column(db.Text)

    # Relationships
    pallet = db.relationship('Pallet', back_populates='movements')
    operator = db.relationship('User')

    def __repr__(self):
        return f'<Movement {self.pallet.barcode} to {self.to_location}>'


class ColdStorageRoom(db.Model):
    __tablename__ = 'cold_storage_rooms'

    id = db.Column(db.Integer, primary_key=True)
    room_number = db.Column(db.String(20), unique=True, nullable=False)
    room_name = db.Column(db.String(100))
    capacity_kg = db.Column(db.Integer)
    is_active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def __repr__(self):
        return f'<ColdStorageRoom {self.room_number}>'


class PackingBatch(db.Model):
    __tablename__ = 'packing_batches'

    id = db.Column(db.Integer, primary_key=True)
    unique_id = db.Column(db.String(20), unique=True, nullable=False, index=True)  # 000001-999999
    packing_date = db.Column(db.Date, nullable=False)
    packing_time = db.Column(db.Time, nullable=False)
    responsible_employee = db.Column(db.Integer, db.ForeignKey('users.internal_number'), nullable=False)
    combo_list = db.Column(db.String(100), nullable=False)  # Derived from inputs (e.g., O7W6)

    total_input_kg = db.Column(db.Integer, nullable=False)
    total_output_kg = db.Column(db.Integer, nullable=False)
    reconciled = db.Column(db.Boolean, default=False)

    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    created_by = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)

    # Relationships
    employee = db.relationship('User', foreign_keys=[responsible_employee])
    creator = db.relationship('User', foreign_keys=[created_by])
    inputs = db.relationship('PackingBatchInput', back_populates='batch', lazy='dynamic')
    outputs = db.relationship('PackingOutput', back_populates='batch', lazy='dynamic')

    def __repr__(self):
        return f'<PackingBatch {self.unique_id} - {self.packing_date}>'


class PackingBatchInput(db.Model):
    __tablename__ = 'packing_batch_inputs'

    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('packing_batches.id'), nullable=False)
    pallet_id = db.Column(db.Integer, db.ForeignKey('pallets.id'), nullable=False)
    used_kg = db.Column(db.Integer, nullable=False)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

    # Relationships
    batch = db.relationship('PackingBatch', back_populates='inputs')
    pallet = db.relationship('Pallet', back_populates='batch_inputs')

    def __repr__(self):
        return f'<BatchInput {self.batch.unique_id} - {self.pallet.barcode} ({self.used_kg}kg)>'


class PackingOutput(db.Model):
    __tablename__ = 'packing_outputs'

    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('packing_batches.id'), nullable=False)
    barcode = db.Column(db.String(150), unique=True, nullable=False, index=True)
    output_type = db.Column(db.String(5), nullable=False)  # P, S, SP, W
    weight_kg = db.Column(db.Integer, nullable=False)

    # Unit info (required for P and SP)
    unit_count = db.Column(db.Integer)
    unit_type = db.Column(db.String(20))  # CL, CT, PN, NA

    # Location tracking
    status = db.Column(db.String(20), default='ready')  # ready, in_cold_storage, ready_for_export, exported, shipped
    current_location = db.Column(db.String(100))  # cold_storage_room_X, warehouse, etc.

    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # Relationships
    batch = db.relationship('PackingBatch', back_populates='outputs')

    def __repr__(self):
        return f'<PackingOutput {self.barcode} ({self.output_type}) - {self.weight_kg}kg>'


class ExportBatch(db.Model):
    __tablename__ = 'export_batches'

    id = db.Column(db.Integer, primary_key=True)
    unique_id = db.Column(db.String(20), unique=True, nullable=False, index=True)  # Format: EXP-YYMM-NNNNNN
    export_date = db.Column(db.Date, nullable=False)
    export_time = db.Column(db.Time, nullable=False)
    responsible_employee = db.Column(db.Integer, db.ForeignKey('users.internal_number'), nullable=False)
    combo_list = db.Column(db.String(100), nullable=False)  # Derived from inputs

    # Weight reconciliation
    total_input_kg = db.Column(db.Integer, nullable=False)
    total_output_kg = db.Column(db.Integer, nullable=False)
    reconciled = db.Column(db.Boolean, default=False)

    # Export-specific fields
    destination = db.Column(db.String(200))  # Destination country/location
    container_number = db.Column(db.String(50))  # Shipping container ID
    notes = db.Column(db.Text)

    # Audit
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    created_by = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)

    # Relationships
    employee = db.relationship('User', foreign_keys=[responsible_employee])
    creator = db.relationship('User', foreign_keys=[created_by])
    pallet_inputs = db.relationship('ExportBatchPalletInput', back_populates='batch', lazy='dynamic')
    output_inputs = db.relationship('ExportBatchOutputInput', back_populates='batch', lazy='dynamic')
    export_outputs = db.relationship('ExportOutput', back_populates='batch', lazy='dynamic')

    def __repr__(self):
        return f'<ExportBatch {self.unique_id} - {self.export_date}>'


class ExportBatchPalletInput(db.Model):
    __tablename__ = 'export_batch_pallet_inputs'

    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('export_batches.id'), nullable=False)
    pallet_id = db.Column(db.Integer, db.ForeignKey('pallets.id'), nullable=False)
    used_kg = db.Column(db.Integer, nullable=False)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

    # Relationships
    batch = db.relationship('ExportBatch', back_populates='pallet_inputs')
    pallet = db.relationship('Pallet')

    def __repr__(self):
        return f'<ExportBatchPalletInput {self.batch.unique_id} - Pallet {self.pallet.barcode} ({self.used_kg}kg)>'


class ExportBatchOutputInput(db.Model):
    __tablename__ = 'export_batch_output_inputs'

    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('export_batches.id'), nullable=False)
    output_id = db.Column(db.Integer, db.ForeignKey('packing_outputs.id'), nullable=False)
    used_kg = db.Column(db.Integer, nullable=False)  # Full weight of output
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

    # Relationships
    batch = db.relationship('ExportBatch', back_populates='output_inputs')
    output = db.relationship('PackingOutput')

    def __repr__(self):
        return f'<ExportBatchOutputInput {self.batch.unique_id} - Output {self.output.barcode} ({self.used_kg}kg)>'


class ExportOutput(db.Model):
    __tablename__ = 'export_outputs'

    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('export_batches.id'), nullable=False)
    barcode = db.Column(db.String(200), unique=True, nullable=False, index=True)
    output_type = db.Column(db.String(10), nullable=False)  # CARTON, PALLET, CONTAINER
    weight_kg = db.Column(db.Integer, nullable=False)
    unit_count = db.Column(db.Integer)
    unit_type = db.Column(db.String(20))  # CARTON, BOX, PALLET
    status = db.Column(db.String(20), default='ready_to_ship')  # ready_to_ship, shipped, delivered
    shipped_date = db.Column(db.Date)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # Relationships
    batch = db.relationship('ExportBatch', back_populates='export_outputs')

    def __repr__(self):
        return f'<ExportOutput {self.barcode} ({self.output_type}) - {self.weight_kg}kg>'
