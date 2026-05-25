# Code Snippets & Patterns
_Reusable patterns specific to this project._

---

## Backend — Role Check Pattern

```python
# Single role
if current_user.role != 'admin':
    return jsonify({'error': 'Unauthorized'}), 403

# Multiple roles
ALLOWED = ['admin', 'operator', 'operator_receiving']
if current_user.role not in ALLOWED:
    return jsonify({'error': 'Unauthorized'}), 403
```

## Backend — Row Locking (ALWAYS use on batch creation)

```python
# Prevents weight race conditions between simultaneous users
pallet = Pallet.query.filter_by(barcode=barcode).with_for_update().first()
if not pallet:
    return jsonify({'error': 'Pallet not found'}), 404
if pallet.current_weight_kg < used_kg:
    return jsonify({'error': 'Not enough weight'}), 400
pallet.current_weight_kg -= used_kg
db.session.commit()
```

## Backend — Standard Route Template

```python
@bp.route('/example', methods=['POST'])
@login_required
def example():
    ALLOWED = ['admin', 'operator']
    if current_user.role not in ALLOWED:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json()
    if not data or not data.get('required_field'):
        return jsonify({'error': 'required_field is required'}), 400

    # ... logic ...

    db.session.commit()
    return jsonify({'message': 'Success', 'id': obj.id}), 201
```

## Frontend — useAuth Hook Usage

```jsx
import { useAuth } from '../services/AuthContext';

const MyComponent = () => {
  const { user, isAdmin, canReceive, canPack, canColdStorageExport } = useAuth();

  return (
    <div>
      {isAdmin && <AdminOnlySection />}
      {canReceive && <ReceivingButton />}
      {canPack && <PackingButton />}
      {canColdStorageExport && <ExportButton />}
    </div>
  );
};
```

## Frontend — API Call Pattern

```jsx
const [loading, setLoading] = useState(false);
const [error, setError] = useState(null);

const loadData = async () => {
  setLoading(true);
  setError(null);
  try {
    const response = await someAPI.getData();
    setData(response.data);
  } catch (err) {
    setError(err.response?.data?.error || 'Failed to load data');
  } finally {
    setLoading(false);
  }
};
```

## Frontend — Adding a New Role-Protected Route (App.jsx)

```jsx
<Route
  path="/new-page"
  element={
    <ProtectedRoute roles={['admin', 'operator']}>
      <NewPage />
    </ProtectedRoute>
  }
/>
```

## Frontend — Adding Nav Link (Layout.jsx)

```jsx
{canReceive && (
  <li>
    <NavLink to="/new-page">New Page</NavLink>
  </li>
)}
```

---

## DB — Useful Queries (psql)

```sql
-- Check pallet weights
SELECT barcode, initial_weight_kg, current_weight_kg, status
FROM pallets ORDER BY created_at DESC LIMIT 20;

-- Check users
SELECT username, role, is_active FROM users;

-- Check cold storage inventory
SELECT p.barcode, p.current_weight_kg, p.current_location
FROM pallets p WHERE p.status = 'in_cold_storage';

-- Check combo codes
SELECT code, lot_number, variety, is_active FROM combination_codes;
```

## Bash — Check What's Running

```bash
# Check ports
netstat -ano | grep -E "3000|5000" | grep LISTENING

# Check disk space
wmic logicaldisk where "DeviceID='C:'" get FreeSpace,Size

# Check WiFi IP
netsh interface ip show address "Wi-Fi" | grep "IP Address"
```
