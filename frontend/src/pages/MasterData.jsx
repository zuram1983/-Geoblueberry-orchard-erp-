import React, { useState, useEffect } from 'react';
import { masterDataAPI } from '../services/api';

const MasterData = () => {
  const [combinations, setCombinations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [message, setMessage] = useState(null);
  const [showForm, setShowForm] = useState({ type: null, data: null });

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const [combosRes, roomsRes] = await Promise.all([
        masterDataAPI.getCombinationCodes(),
        masterDataAPI.getColdStorageRooms(),
      ]);
      setCombinations(combosRes.data);
      setRooms(roomsRes.data);
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  const handleDeactivateCombination = async (id, force = false) => {
    try {
      await masterDataAPI.deleteCombinationCode(id, force);
      setMessage({ type: 'success', text: 'კომბინაციის კოდი გაუქმებულია' });
      loadData();
    } catch (error) {
      if (error.response?.status === 409) {
        const msg = error.response.data.error;
        if (window.confirm(msg + '\n\nმაინც გაუქმება?')) {
          await handleDeactivateCombination(id, true);
        }
      } else {
        setMessage({ type: 'error', text: error.response?.data?.error || 'ოპერაცია ვერ შესრულდა' });
      }
    }
  };

  const handleSaveCombination = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());
    data.lot_number = parseInt(data.lot_number);
    try {
      if (showForm.data?.id) {
        await masterDataAPI.updateCombinationCode(showForm.data.id, data);
        setMessage({ type: 'success', text: 'კომბინაციის კოდი განახლებულია' });
      } else {
        await masterDataAPI.createCombinationCode(data);
        setMessage({ type: 'success', text: 'კომბინაციის კოდი შექმნილია' });
      }
      setShowForm({ type: null, data: null });
      loadData();
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.error || 'ოპერაცია ვერ შესრულდა' });
    }
  };

  const handleSaveRoom = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());
    if (data.capacity_kg) data.capacity_kg = parseInt(data.capacity_kg);
    try {
      if (showForm.data?.id) {
        await masterDataAPI.updateColdStorageRoom(showForm.data.id, data);
        setMessage({ type: 'success', text: 'ოთახი განახლებულია' });
      } else {
        await masterDataAPI.createColdStorageRoom(data);
        setMessage({ type: 'success', text: 'ოთახი შექმნილია' });
      }
      setShowForm({ type: null, data: null });
      loadData();
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.error || 'ოპერაცია ვერ შესრულდა' });
    }
  };

  return (
    <div>
      <div className="page-header">
        <h2>ძირითადი მონაცემები</h2>
        <p>კომბინაციის კოდების და სამაცივრო ოთახების მართვა</p>
      </div>

      {message && (
        <div className={`alert alert-${message.type === 'success' ? 'success' : 'error'}`}>
          {message.text}
        </div>
      )}

      <div className="card">
        <div className="card-header flex-between">
          <span>კომბინაციის კოდები</span>
          <button className="btn btn-primary" onClick={() => setShowForm({ type: 'combination', data: null })}>
            + დამატება
          </button>
        </div>

        {showForm.type === 'combination' && (
          <form onSubmit={handleSaveCombination} style={{ padding: '15px', background: '#f8f9fa', marginBottom: '15px' }}>
            <div className="form-row">
              <div className="form-group">
                <label>კოდი *</label>
                <input name="code" defaultValue={showForm.data?.code} required disabled={!!showForm.data} />
              </div>
              <div className="form-group">
                <label>ლოტის ნომერი *</label>
                <input type="number" name="lot_number" defaultValue={showForm.data?.lot_number} required />
              </div>
              <div className="form-group">
                <label>დროშის ფერი *</label>
                <input name="flag_color" defaultValue={showForm.data?.flag_color} required />
              </div>
              <div className="form-group">
                <label>ჯიში *</label>
                <input name="variety" defaultValue={showForm.data?.variety} required />
              </div>
            </div>
            <div className="flex flex-gap">
              <button type="submit" className="btn btn-success">შენახვა</button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowForm({ type: null })}>გაუქმება</button>
            </div>
          </form>
        )}

        <table>
          <thead>
            <tr>
              <th>კოდი</th>
              <th>ლოტი</th>
              <th>დროშის ფერი</th>
              <th>ჯიში</th>
              <th>მოქმედებები</th>
            </tr>
          </thead>
          <tbody>
            {combinations.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.code}</strong></td>
                <td>{c.lot_number}</td>
                <td>{c.flag_color}</td>
                <td>{c.variety}</td>
                <td>
                  <button className="btn btn-secondary" style={{ fontSize: '12px', padding: '5px 10px', marginRight: '5px' }}
                    onClick={() => setShowForm({ type: 'combination', data: c })}>რედაქტირება</button>
                  <button className="btn btn-danger" style={{ fontSize: '12px', padding: '5px 10px' }}
                    onClick={() => handleDeactivateCombination(c.id)}>გაუქმება</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="card-header flex-between">
          <span>სამაცივრო ოთახები</span>
          <button className="btn btn-primary" onClick={() => setShowForm({ type: 'room', data: null })}>
            + დამატება
          </button>
        </div>

        {showForm.type === 'room' && (
          <form onSubmit={handleSaveRoom} style={{ padding: '15px', background: '#f8f9fa', marginBottom: '15px' }}>
            <div className="form-row">
              <div className="form-group">
                <label>ოთახის ნომერი *</label>
                <input name="room_number" defaultValue={showForm.data?.room_number} required disabled={!!showForm.data} />
              </div>
              <div className="form-group">
                <label>ოთახის სახელი</label>
                <input name="room_name" defaultValue={showForm.data?.room_name} />
              </div>
              <div className="form-group">
                <label>ტევადობა (კგ)</label>
                <input type="number" name="capacity_kg" defaultValue={showForm.data?.capacity_kg} />
              </div>
            </div>
            <div className="flex flex-gap">
              <button type="submit" className="btn btn-success">შენახვა</button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowForm({ type: null })}>გაუქმება</button>
            </div>
          </form>
        )}

        <table>
          <thead>
            <tr>
              <th>ოთახის ნომერი</th>
              <th>ოთახის სახელი</th>
              <th>ტევადობა (კგ)</th>
              <th>მოქმედებები</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.room_number}</strong></td>
                <td>{r.room_name}</td>
                <td>{r.capacity_kg || 'შეუზღუდავი'}</td>
                <td>
                  <button className="btn btn-secondary" style={{ fontSize: '12px', padding: '5px 10px' }}
                    onClick={() => setShowForm({ type: 'room', data: r })}>რედაქტირება</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MasterData;
