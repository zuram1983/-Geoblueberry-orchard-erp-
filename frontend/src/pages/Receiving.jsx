import React, { useState, useEffect } from 'react';
import { useAuth } from '../services/AuthContext';
import { receivingAPI, masterDataAPI, coldStorageAPI, authAPI } from '../services/api';
import { PrintableBarcode } from '../components/BarcodeDisplay';

const Receiving = () => {
  const { user } = useAuth();
  const [combinations, setCombinations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [operators, setOperators] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [generatedBarcode, setGeneratedBarcode] = useState(null);
  const [recentPallets, setRecentPallets] = useState([]);
  const [showPallets, setShowPallets] = useState(false);
  const [showRoomSelector, setShowRoomSelector] = useState(false);
  const [selectedPalletForTransfer, setSelectedPalletForTransfer] = useState(null);
  const today = new Date().toISOString().split('T')[0];
  const sevenDaysAgo = (() => { const d = new Date(); d.setDate(d.getDate() - 6); return d.toISOString().split('T')[0]; })();
  const [palletFilterStart, setPalletFilterStart] = useState(sevenDaysAgo);
  const [palletFilterEnd, setPalletFilterEnd] = useState(today);

  const [formData, setFormData] = useState({
    combination_code: '',
    harvest_date: new Date().toISOString().split('T')[0],
    receiving_time: new Date().toTimeString().slice(0, 5),
    box_type: '3kg',
    box_count: '',
    weight_kg: '',
    responsible_employee: user?.internal_number || 1,
    quality_odor: '',
    quality_color: '',
    quality_insects: '',
    quality_other: '',
  });

  useEffect(() => {
    loadCombinations();
    loadRooms();
    loadOperators();
  }, []);

  const loadCombinations = async () => {
    try {
      const response = await masterDataAPI.getCombinationCodes();
      setCombinations(response.data);
    } catch (error) {
      console.error('Error loading combinations:', error);
    }
  };

  const loadRooms = async () => {
    try {
      const response = await masterDataAPI.getColdStorageRooms();
      setRooms(response.data);
    } catch (error) {
      console.error('Error loading rooms:', error);
    }
  };

  const loadOperators = async () => {
    try {
      const response = await authAPI.getOperators();
      setOperators(response.data);
    } catch (error) {
      console.error('Error loading operators:', error);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    setGeneratedBarcode(null);

    try {
      const response = await receivingAPI.createPallet(formData);

      setMessage({
        type: 'success',
        text: 'პალეტი წარმატებით დარეგისტრირდა!',
      });

      setGeneratedBarcode(response.data.pallet);

      setFormData({
        ...formData,
        box_count: '',
        weight_kg: '',
        quality_odor: '',
        quality_color: '',
        quality_insects: '',
        quality_other: '',
      });

      if (showPallets) {
        loadRecentPallets(palletFilterStart, palletFilterEnd);
      }
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'პალეტის რეგისტრაცია ვერ მოხერხდა',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadRecentPallets = async (startStr, endStr) => {
    try {
      const response = await receivingAPI.getPallets();
      const filtered = response.data.filter(pallet => {
        const palletDate = new Date(pallet.created_at).toISOString().split('T')[0];
        return palletDate >= startStr && palletDate <= endStr;
      });
      setRecentPallets(filtered);
    } catch (error) {
      console.error('Error loading recent pallets:', error);
    }
  };

  const handleMoveToColdStorage = async (barcode) => {
    setSelectedPalletForTransfer(barcode);
    setShowRoomSelector(true);
  };

  const handleRoomSelected = async (roomNumber) => {
    const barcode = selectedPalletForTransfer;
    setShowRoomSelector(false);
    setSelectedPalletForTransfer(null);

    if (!barcode) return;

    setLoading(true);
    setMessage(null);

    try {
      await coldStorageAPI.receivePallet({
        barcode: barcode,
        room_number: roomNumber,
      });

      setMessage({
        type: 'success',
        text: `პალეტი ${barcode} გადაიტანა სამაცივრო ოთახში ${roomNumber}`,
      });

      await loadRecentPallets(palletFilterStart, palletFilterEnd);
    } catch (error) {
      console.error('Error moving to cold storage:', error);
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `პალეტის ${barcode} სამაცივრეში გადატანა ვერ მოხერხდა`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleMoveToPacking = async (barcode) => {
    if (!confirm(`გადაიტანოთ პალეტი ${barcode} შეფუთვის ზონაში?`)) {
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      await coldStorageAPI.moveToPacking(barcode);

      setMessage({
        type: 'success',
        text: `პალეტი ${barcode} გადაიტანა შეფუთვის ზონაში`,
      });

      await loadRecentPallets(palletFilterStart, palletFilterEnd);
    } catch (error) {
      console.error('Error moving to packing:', error);
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `პალეტის ${barcode} შეფუთვაში გადატანა ვერ მოხერხდა`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePrintPalletLabel = (pallet) => {
    const printWindow = window.open('', '', 'width=800,height=600');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>პალეტის ეტიკეტი - ${pallet.barcode}</title>
        <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 20px;
            text-align: center;
          }
          .label-container {
            border: 2px solid #000;
            padding: 20px;
            display: inline-block;
            background: white;
          }
          .label-title {
            font-size: 20px;
            font-weight: bold;
            margin-bottom: 15px;
          }
          .label-info {
            margin: 10px 0;
            font-size: 14px;
          }
          .label-info strong {
            display: inline-block;
            width: 120px;
            text-align: right;
            margin-right: 10px;
          }
          svg {
            margin: 15px 0;
          }
          @media print {
            body {
              margin: 0;
              padding: 10px;
            }
          }
        </style>
      </head>
      <body>
        <div class="label-container">
          <div class="label-title">პალეტის შტრიხკოდი</div>
          <svg id="barcode"></svg>
          <div class="label-info"><strong>კომბინაცია:</strong> ${pallet.combination_code}</div>
          <div class="label-info"><strong>ლოტის ნომ.:</strong> ${pallet.lot_number}</div>
          <div class="label-info"><strong>ჯიში:</strong> ${pallet.variety}</div>
          <div class="label-info"><strong>მოკრეფის თარ.:</strong> ${pallet.harvest_date}</div>
          <div class="label-info"><strong>წონა:</strong> ${pallet.current_weight_kg} კგ</div>
          <div class="label-info"><strong>სტატუსი:</strong> ${pallet.status}</div>
        </div>
        <script>
          JsBarcode("#barcode", "${pallet.barcode}", {
            format: "CODE128",
            width: 2,
            height: 60,
            displayValue: true,
            fontSize: 16,
            margin: 10
          });

          setTimeout(() => {
            window.print();
          }, 500);
        </script>
      </body>
      </html>
    `);

    printWindow.document.close();
  };

  const statusLabel = (status) => {
    const labels = {
      received: 'მიღებული',
      in_cold_storage: 'სამაცივრეში',
      in_packing: 'შეფუთვაში',
      consumed: 'მოხმარებული',
    };
    return labels[status] || status;
  };

  return (
    <div>
      <div className="page-header">
        <h2>პალეტების მიღება</h2>
        <p>ახალი პალეტების რეგისტრაცია და შტრიხკოდების გენერაცია</p>
      </div>

      {message && (
        <div className={`alert alert-${message.type === 'success' ? 'success' : 'error'}`}>
          {message.text}
        </div>
      )}

      {generatedBarcode && (
        <div className="card" style={{ background: '#d4edda', borderColor: '#c3e6cb' }}>
          <div className="card-header" style={{ color: '#155724' }}>
            ✅ პალეტის შტრიხკოდი გენერირებულია
          </div>

          <PrintableBarcode
            barcode={generatedBarcode.barcode}
            combination={generatedBarcode.combination_code}
            lot={generatedBarcode.lot_number}
            variety={generatedBarcode.variety}
            date={generatedBarcode.harvest_date}
            weight={generatedBarcode.weight_kg}
            title="პალეტის შტრიხკოდი"
          />
        </div>
      )}

      <div className="card">
        <div className="card-header">ახალი პალეტის რეგისტრაცია</div>

        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="combination_code">კომბინაციის კოდი *</label>
              <select
                id="combination_code"
                name="combination_code"
                value={formData.combination_code}
                onChange={handleChange}
                required
              >
                <option value="">კომბინაცია...</option>
                {combinations.map((combo) => (
                  <option key={combo.id} value={combo.code}>
                    {combo.code} - ლოტი {combo.lot_number} - {combo.variety} ({combo.flag_color})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="harvest_date">მოკრეფის თარიღი *</label>
              <input
                type="date"
                id="harvest_date"
                name="harvest_date"
                value={formData.harvest_date}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="receiving_time">მიღების დრო *</label>
              <input
                type="time"
                id="receiving_time"
                name="receiving_time"
                value={formData.receiving_time}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="box_type">ყუთის ტიპი *</label>
              <select
                id="box_type"
                name="box_type"
                value={formData.box_type}
                onChange={handleChange}
                required
              >
                <option value="3kg">3კგ ყუთი</option>
                <option value="500g_punnet">შავი ყუთი (500გ პუნეტები)</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="box_count">ყუთების რაოდენობა *</label>
              <input
                type="number"
                id="box_count"
                name="box_count"
                value={formData.box_count}
                onChange={handleChange}
                min="1"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="weight_kg">პალეტის წონა (კგ) *</label>
              <input
                type="number"
                id="weight_kg"
                name="weight_kg"
                value={formData.weight_kg}
                onChange={handleChange}
                min="1"
                required
              />
              <small>მხოლოდ მთელი რიცხვი</small>
            </div>

            <div className="form-group">
              <label htmlFor="responsible_employee">პასუხისმგებელი თანამშრომელი *</label>
              <select
                id="responsible_employee"
                name="responsible_employee"
                value={formData.responsible_employee}
                onChange={handleChange}
                required
              >
                <option value="">თანამშრომელი...</option>
                {operators.map((op) => (
                  <option key={op.internal_number} value={op.internal_number}>
                    #{op.internal_number} — {op.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="card-header" style={{ marginTop: '20px' }}>ხარისხის შეფასება</div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="quality_odor">სუნი</label>
              <input
                type="text"
                id="quality_odor"
                name="quality_odor"
                value={formData.quality_odor}
                onChange={handleChange}
                placeholder="მაგ. ნორმალური, მოცვის სუნი"
              />
            </div>

            <div className="form-group">
              <label htmlFor="quality_color">ფერი</label>
              <input
                type="text"
                id="quality_color"
                name="quality_color"
                value={formData.quality_color}
                onChange={handleChange}
                placeholder="მაგ. კარგი, ფერმკრთალი"
              />
            </div>

            <div className="form-group">
              <label htmlFor="quality_insects">მწერები/კვალი</label>
              <input
                type="text"
                id="quality_insects"
                name="quality_insects"
                value={formData.quality_insects}
                onChange={handleChange}
                placeholder="მაგ. არ არის, არის"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="quality_other">სხვა დეფექტები</label>
            <textarea
              id="quality_other"
              name="quality_other"
              value={formData.quality_other}
              onChange={handleChange}
              rows="3"
              placeholder="სხვა ვიზუალური დეფექტები ან შენიშვნები..."
            />
          </div>

          <button type="submit" className="btn btn-success" disabled={loading}>
            {loading ? 'გენერაცია...' : '📦 პალეტის შტრიხკოდის გენერაცია'}
          </button>
        </form>
      </div>

      <div className="card" style={{ marginTop: '20px' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span>📋 მიღებული პალეტები</span>
            {showPallets && (
              <span style={{
                background: '#17a2b8',
                color: '#fff',
                borderRadius: '12px',
                padding: '2px 10px',
                fontSize: '12px',
                fontWeight: 'normal'
              }}>
                {palletFilterStart} – {palletFilterEnd}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label style={{ margin: 0, fontWeight: 'normal', fontSize: '14px' }}>
              დან:&nbsp;
              <input
                type="date"
                value={palletFilterStart}
                onChange={(e) => {
                  setPalletFilterStart(e.target.value);
                  if (showPallets) loadRecentPallets(e.target.value, palletFilterEnd);
                }}
                style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '14px' }}
              />
            </label>
            <label style={{ margin: 0, fontWeight: 'normal', fontSize: '14px' }}>
              მდე:&nbsp;
              <input
                type="date"
                value={palletFilterEnd}
                onChange={(e) => {
                  setPalletFilterEnd(e.target.value);
                  if (showPallets) loadRecentPallets(palletFilterStart, e.target.value);
                }}
                style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '14px' }}
              />
            </label>
            <button
              className="btn btn-primary"
              onClick={() => {
                const next = !showPallets;
                setShowPallets(next);
                if (next) loadRecentPallets(palletFilterStart, palletFilterEnd);
              }}
              style={{ fontSize: '14px', padding: '6px 15px' }}
            >
              {showPallets ? '🔼 დამალვა' : '🔽 პალეტების ჩვენება'}
            </button>
          </div>
        </div>

        {showPallets && (
          <div style={{ padding: '15px' }}>
            {recentPallets.length === 0 ? (
              <p style={{ textAlign: 'center', color: '#666', padding: '20px' }}>
                პალეტები ვერ მოიძებნა {palletFilterStart}-დან {palletFilterEnd}-მდე
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>შტრიხკოდი</th>
                      <th>კომბინაცია</th>
                      <th>ჯიში</th>
                      <th>ლოტის ნომ.</th>
                      <th>მოკრეფის თარ.</th>
                      <th>წონა (კგ)</th>
                      <th>სტატუსი</th>
                      <th>მოქმედებები</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentPallets.map((pallet) => (
                      <tr key={pallet.id}>
                        <td style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{pallet.barcode}</td>
                        <td>{pallet.combination_code}</td>
                        <td>{pallet.variety}</td>
                        <td>{pallet.lot_number}</td>
                        <td>{pallet.harvest_date}</td>
                        <td>{pallet.current_weight_kg} კგ</td>
                        <td>
                          <span className={`badge badge-${pallet.status === 'received' ? 'warning' : pallet.status === 'in_cold_storage' ? 'info' : pallet.status === 'in_packing' ? 'primary' : 'secondary'}`}>
                            {statusLabel(pallet.status)}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                            {pallet.status === 'received' && (
                              <>
                                <button
                                  className="btn btn-info"
                                  onClick={() => handleMoveToColdStorage(pallet.barcode)}
                                  disabled={loading}
                                  style={{ fontSize: '12px', padding: '4px 10px' }}
                                >
                                  ❄️ სამაცივრე
                                </button>
                                <button
                                  className="btn btn-primary"
                                  onClick={() => handleMoveToPacking(pallet.barcode)}
                                  disabled={loading}
                                  style={{ fontSize: '12px', padding: '4px 10px' }}
                                >
                                  📦 შეფუთვა
                                </button>
                              </>
                            )}
                            <button
                              className="btn btn-secondary"
                              onClick={() => handlePrintPalletLabel(pallet)}
                              disabled={loading}
                              style={{ fontSize: '12px', padding: '4px 10px' }}
                            >
                              🖨️ ეტიკეტი
                            </button>
                            {pallet.status !== 'received' && (
                              <span style={{ fontSize: '12px', color: '#666', marginLeft: '5px' }}>
                                {statusLabel(pallet.status)}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {showRoomSelector && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'white',
            padding: '30px',
            borderRadius: '8px',
            maxWidth: '500px',
            width: '90%',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
          }}>
            <h3 style={{ marginTop: 0, marginBottom: '20px', color: '#333' }}>
              სამაცივრო ოთახის არჩევა
            </h3>

            {rooms.length === 0 ? (
              <p style={{ color: '#666', marginBottom: '20px' }}>
                სამაცივრო ოთახები არ არის. დაამატეთ ოთახები ძირითად მონაცემებში.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '10px', marginBottom: '20px' }}>
                {rooms.map((room) => (
                  <button
                    key={room.id}
                    onClick={() => handleRoomSelected(room.room_number)}
                    className="btn btn-info"
                    style={{
                      padding: '15px 10px',
                      fontSize: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <span style={{ fontSize: '20px' }}>❄️</span>
                    <span>ოთახი {room.room_number}</span>
                    {room.room_name && (
                      <small style={{ fontSize: '11px', opacity: 0.8 }}>
                        {room.room_name}
                      </small>
                    )}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => {
                setShowRoomSelector(false);
                setSelectedPalletForTransfer(null);
              }}
              className="btn btn-secondary"
              style={{ width: '100%' }}
            >
              გაუქმება
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Receiving;
