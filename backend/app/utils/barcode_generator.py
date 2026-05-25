"""
Barcode generation logic for pallet receiving and packing outputs.
Follows the exact format specified in requirements.
"""

def generate_pallet_barcode(combination_code, harvest_date, employee_no, receiving_time, weight_kg):
    """
    Generate pallet barcode for receiving.

    Format: {CombinationCode}-{DDMM}-{EmployeeNo}{HH}{MM}{WeightKg}
    Example: O7-0706-11715360

    Args:
        combination_code (str): Combination code (e.g., 'O7', 'W6')
        harvest_date (date): Harvest date
        employee_no (int): Employee internal number
        receiving_time (time): Receiving time (HH:MM)
        weight_kg (int): Pallet weight in KG (integer, no decimals)

    Returns:
        str: Generated barcode
    """
    # DDMM from harvest date
    ddmm = harvest_date.strftime('%d%m')

    # Time as HHMM
    hhmm = receiving_time.strftime('%H%M')

    # Build barcode
    barcode = f"{combination_code}-{ddmm}-{employee_no}{hhmm}{weight_kg}"

    return barcode


def generate_output_barcode(output_type, batch_unique_id, combo_list, packing_date,
                            employee_no, packing_time, weight_kg, unit_count=0, unit_type='NA'):
    """
    Generate output barcode for packing outputs.

    Format: {Type}-{UniqueID}-{ComboList}-{DDMM}-{Units}{UnitCode}-{EmployeeNo}{HH}{MM}{WeightKg}
    Example: SP-000777-O7W6-0706-900CL-11730486

    Args:
        output_type (str): P, S, SP, or W
        batch_unique_id (str): Batch unique ID (e.g., '000777')
        combo_list (str): Derived combination list (e.g., 'O7W6')
        packing_date (date): Packing date
        employee_no (int): Employee internal number
        packing_time (time): Packing time (HH:MM)
        weight_kg (int): Output weight in KG
        unit_count (int): Number of units (required for P/SP)
        unit_type (str): CL, CT, PN, or NA

    Returns:
        str: Generated barcode
    """
    # DDMM from packing date
    ddmm = packing_date.strftime('%d%m')

    # Time as HHMM
    hhmm = packing_time.strftime('%H%M')

    # Unit segment
    unit_segment = f"{unit_count}{unit_type}"

    # Build barcode
    barcode = f"{output_type}-{batch_unique_id}-{combo_list}-{ddmm}-{unit_segment}-{employee_no}{hhmm}{weight_kg}"

    return barcode


def derive_combo_list(combination_codes):
    """
    Derive ComboList from a list of combination codes.

    Rules:
    - Sort alphanumerically
    - Concatenate without separators
    - Remove duplicates

    Example: ['O7', 'W6', 'O7'] -> 'O7W6'

    Args:
        combination_codes (list): List of combination code strings

    Returns:
        str: Derived combo list
    """
    # Remove duplicates and sort
    unique_codes = sorted(set(combination_codes))

    # Concatenate
    combo_list = ''.join(unique_codes)

    return combo_list


def generate_batch_unique_id(year, sequence):
    """
    Generate packing batch unique ID.

    Format: 6-digit sequential number (000001-999999)
    Resets annually.

    Args:
        year (int): Current year
        sequence (int): Sequential number for the year

    Returns:
        str: Formatted unique ID (e.g., '000777')
    """
    return f"{sequence:06d}"


def generate_export_batch_id(year, month, sequence):
    """
    Generate export batch unique ID.

    Format: EXP-{YYMM}-{NNNNNN}
    Example: EXP-2602-000001 (February 2026, sequence 1)
    Resets annually.

    Args:
        year (int): Current year
        month (int): Current month (1-12)
        sequence (int): Sequential number for the year

    Returns:
        str: Formatted export batch ID (e.g., 'EXP-2602-000001')
    """
    yymm = f"{year % 100:02d}{month:02d}"
    return f"EXP-{yymm}-{sequence:06d}"


def generate_export_output_barcode(batch_id, combo_list, export_date,
                                   employee_no, export_time, weight_kg,
                                   unit_count=0, unit_type='NA'):
    """
    Generate export output barcode.

    Format: EX-{BatchID}-{ComboList}-{DDMM}-{Units}{UnitType}-{EmployeeNo}{HHMM}{WeightKg}
    Example: EX-EXP2602000001-O7W6-1202-24CARTON-117153086

    Similar to generate_output_barcode() but with EX prefix and export batch ID format.

    Args:
        batch_id (str): Export batch unique ID (e.g., 'EXP-2602-000001')
        combo_list (str): Derived combination list (e.g., 'O7W6')
        export_date (date): Export date
        employee_no (int): Employee internal number
        export_time (time): Export time (HH:MM)
        weight_kg (int): Export output weight in KG
        unit_count (int): Number of units (cartons, pallets, etc.)
        unit_type (str): CARTON, BOX, PALLET, or NA

    Returns:
        str: Generated export barcode
    """
    # Remove hyphens from batch ID for compactness
    batch_id_clean = batch_id.replace('-', '')

    # DDMM from export date
    ddmm = export_date.strftime('%d%m')

    # Time as HHMM
    hhmm = export_time.strftime('%H%M')

    # Unit segment
    unit_segment = f"{unit_count}{unit_type}"

    # Build barcode
    barcode = f"EX-{batch_id_clean}-{combo_list}-{ddmm}-{unit_segment}-{employee_no}{hhmm}{weight_kg}"

    return barcode
