import React, { useState, useEffect } from 'react';
import { authAPI } from '../services/api';

const Users = () => {
  const [users, setUsers] = useState([]);
  const [message, setMessage] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [editData, setEditData] = useState({ password: '', role: '', is_active: true, employee_name: '', employee_surname: '' });
  const [formData, setFormData] = useState({ username: '', password: '', employee_name: '', employee_surname: '', employee_id: '', internal_number: '', role: 'user' });

  useEffect(() => { loadUsers(); }, []);

  const loadUsers = async () => {
    try {
      const response = await authAPI.getUsers();
      setUsers(response.data);
    } catch (error) {
      console.error('Error loading users:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await authAPI.createUser({ ...formData, internal_number: parseInt(formData.internal_number) });
      setMessage({ type: 'success', text: 'მომხმარებელი შექმნილია' });
      setShowForm(false);
      setFormData({ username: '', password: '', employee_name: '', employee_surname: '', employee_id: '', internal_number: '', role: 'user' });
      loadUsers();
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.error || 'მომხმარებლის შექმნა ვერ მოხერხდა' });
    }
  };

  const handleEdit = (user) => {
    setEditingUser(user.id);
    setEditData({ password: '', role: user.role, is_active: user.is_active, employee_name: user.employee_name || '', employee_surname: user.employee_surname || '' });
  };

  const handleUpdate = async (userId) => {
    try {
      const payload = { role: editData.role, is_active: editData.is_active, employee_name: editData.employee_name, employee_surname: editData.employee_surname };
      if (editData.password) payload.password = editData.password;
      await authAPI.updateUser(userId, payload);
      setMessage({ type: 'success', text: 'მომხმარებელი განახლებულია' });
      setEditingUser(null);
      loadUsers();
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.error || 'განახლება ვერ მოხერხდა' });
    }
  };

  const handleDelete = async (userId, username) => {
    if (!confirm(`წაშალოთ მომხმარებელი ${username}?`)) return;
    try {
      await authAPI.deleteUser(userId);
      setMessage({ type: 'success', text: 'მომხმარებელი წაშლილია' });
      loadUsers();
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.error || 'წაშლა ვერ მოხერხდა' });
    }
  };

  const roleLabel = (role) => {
    const labels = { operator_receiving: 'მიღების ოპ.', operator_packing: 'შეფუთვის ოპ.', operator_ce: 'სამაც. & ექსპ. ოპ.', operator: 'სრული ოპერატორი', admin: 'ადმინისტრატორი', user: 'მომხმარებელი' };
    return labels[role] || role;
  };

  return (
    <div>
      <div className="page-header">
        <h2>მომხმარებლების მართვა</h2>
        <p>სისტემის მომხმარებლებისა და როლების მართვა</p>
      </div>

      {message && (
        <div className={`alert alert-${message.type === 'success' ? 'success' : 'error'}`}>{message.text}</div>
      )}

      <div className="card">
        <div className="card-header flex-between">
          <span>მომხმარებლები ({users.length})</span>
          <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
            {showForm ? 'გაუქმება' : '+ მომხმარებლის დამატება'}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} style={{ padding: '15px', background: '#f8f9fa', marginBottom: '15px' }}>
            <div className="form-row">
              <div className="form-group">
                <label>მომხმარებლის სახელი *</label>
                <input value={formData.username} onChange={(e) => setFormData({ ...formData, username: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>პაროლი *</label>
                <input type="password" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} minLength="8" required />
              </div>
              <div className="form-group">
                <label>სახელი *</label>
                <input value={formData.employee_name} onChange={(e) => setFormData({ ...formData, employee_name: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>გვარი *</label>
                <input value={formData.employee_surname} onChange={(e) => setFormData({ ...formData, employee_surname: e.target.value })} required />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>თანამშრომლის ID *</label>
                <input value={formData.employee_id} onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>შიდა ნომერი *</label>
                <input type="number" value={formData.internal_number} onChange={(e) => setFormData({ ...formData, internal_number: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>როლი *</label>
                <select value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })} required>
                  <option value="user">მომხმარებელი (მხოლოდ კითხვა)</option>
                  <option value="operator_receiving">ოპერატორი — მიღება</option>
                  <option value="operator_packing">ოპერატორი — შეფუთვა</option>
                  <option value="operator_ce">ოპერატორი — სამაცივრო &amp; ექსპორტი</option>
                  <option value="operator">ოპერატორი (სრული წვდომა)</option>
                  <option value="admin">ადმინისტრატორი</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-success">მომხმარებლის შექმნა</button>
          </form>
        )}

        <table>
          <thead>
            <tr>
              <th>მომხმარებელი</th>
              <th>სახელი</th>
              <th>ID</th>
              <th>შიდა #</th>
              <th>როლი</th>
              <th>სტატუსი</th>
              <th>მოქმედებები</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <React.Fragment key={u.id}>
                <tr>
                  <td><strong>{u.username}</strong></td>
                  <td>{u.name}</td>
                  <td>{u.employee_id}</td>
                  <td>{u.internal_number}</td>
                  <td>
                    <span className={`badge badge-${u.role === 'admin' ? 'danger' : u.role.startsWith('operator') ? 'warning' : 'info'}`}>
                      {roleLabel(u.role)}
                    </span>
                  </td>
                  <td>
                    <span className={`badge badge-${u.is_active ? 'success' : 'danger'}`}>
                      {u.is_active ? 'აქტიური' : 'არააქტიური'}
                    </span>
                  </td>
                  <td>
                    <button className="btn btn-primary" style={{ fontSize: '12px', padding: '5px 10px', marginRight: '5px' }}
                      onClick={() => editingUser === u.id ? setEditingUser(null) : handleEdit(u)}>
                      {editingUser === u.id ? 'გაუქმება' : 'რედაქტირება'}
                    </button>
                    <button className="btn btn-danger" style={{ fontSize: '12px', padding: '5px 10px' }}
                      onClick={() => handleDelete(u.id, u.username)}>წაშლა</button>
                  </td>
                </tr>
                {editingUser === u.id && (
                  <tr>
                    <td colSpan="7" style={{ background: '#f0f7ff', padding: '15px' }}>
                      <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label>ახალი პაროლი</label>
                          <input type="password" placeholder="დატოვეთ ცარიელი შენახვისთვის" value={editData.password}
                            onChange={(e) => setEditData({ ...editData, password: e.target.value })} style={{ minWidth: '200px' }} />
                        </div>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label>სახელი</label>
                          <input value={editData.employee_name} onChange={(e) => setEditData({ ...editData, employee_name: e.target.value })} />
                        </div>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label>გვარი</label>
                          <input value={editData.employee_surname} onChange={(e) => setEditData({ ...editData, employee_surname: e.target.value })} />
                        </div>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label>როლი</label>
                          <select value={editData.role} onChange={(e) => setEditData({ ...editData, role: e.target.value })}>
                            <option value="user">მომხმარებელი (მხოლოდ კითხვა)</option>
                            <option value="operator_receiving">ოპერატორი — მიღება</option>
                            <option value="operator_packing">ოპერატორი — შეფუთვა</option>
                            <option value="operator_ce">ოპერატორი — სამაცივრო &amp; ექსპორტი</option>
                            <option value="operator">ოპერატორი (სრული წვდომა)</option>
                            <option value="admin">ადმინისტრატორი</option>
                          </select>
                        </div>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label>სტატუსი</label>
                          <select value={editData.is_active} onChange={(e) => setEditData({ ...editData, is_active: e.target.value === 'true' })}>
                            <option value="true">აქტიური</option>
                            <option value="false">არააქტიური</option>
                          </select>
                        </div>
                        <button className="btn btn-success" style={{ fontSize: '12px', padding: '5px 15px' }} onClick={() => handleUpdate(u.id)}>
                          ცვლილებების შენახვა
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Users;
