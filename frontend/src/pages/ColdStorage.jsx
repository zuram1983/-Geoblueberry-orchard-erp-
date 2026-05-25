import React, { useState, useEffect } from 'react';
import { coldStorageAPI, masterDataAPI, receivingAPI, packingAPI } from '../services/api';
import barcodeScanner from '../utils/barcodeScanner';

const ColdStorage = () => {
  const [rooms, setRooms] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [palletInfo, setPalletInfo] = useState(null);
  const [outputInfo, setOutputInfo] = useState(null);
  const [selectedRoom, setSelectedRoom] = useState('');
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scannerActive, setScannerActive] = useState(false);
  const [expandedRooms, setExpandedRooms] = useState({});

  useEffect(() => {
    loadRooms();
    loadInventory();
  }, []);

  useEffect(() => {
    barcodeScanner.start();
    setScannerActive(true);

    const unsubscribe = barcodeScanner.onScan((barcode) => {
      console.log('Scanned:', barcode);
      setScannedBarcode(barcode);
      lookupPallet(barcode);
    });

    return () => {
      barcodeScanner.stop();
      unsubscribe();
    };
  }, []);

  const loadRooms = async () => {
    try {
      const response = await masterDataAPI.getColdStorageRooms();
      setRooms(response.data);
    } catch (error) {
      console.error('Error loading rooms:', error);
    }
  };

  const loadInventory = async () => {
    setLoading(true);
    setMessage(null);

    try {
      const response = await coldStorageAPI.getInventory();
      setInventory(response.data);

      setExpandedRooms(prev => {
        const expanded = { ...prev };
        response.data.forEach((room) => {
          if (expanded[room.room] === undefined) {
            expanded[room.room] = true;
          }
        });
        return expanded;
      });

      if (response.data.length === 0) {
        setMessage({
          type: 'info',
          text: 'სამაცივრეში პალეტები არ არის'
        });
      } else {
        const totalPallets = response.data.reduce((sum, room) => sum + room.total_pallets, 0);
        const totalOutputs = response.data.reduce((sum, room) => sum + (room.total_outputs || 0), 0);
        setMessage({
          type: 'success',
          text: `მარაგი ჩაიტვირთა: ${totalPallets} პალეტი + ${totalOutputs} გამოსავალი ${response.data.length} ოთახში`
        });
      }
    } catch (error) {
      console.error('Error loading inventory:', error);
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'სამაცივრო მარაგის ჩატვირთვა ვერ მოხერხდა'
      });
      setInventory([]);
    } finally {
      setLoading(false);
    }
  };

  const toggleRoom = (roomName) => {
    setExpandedRooms(prev => ({
      ...prev,
      [roomName]: !prev[roomName]
    }));
  };

  const isOutputBarcode = (barcode) => {
    return /^(P|S|SP|W)-/.test(barcode);
  };

  const lookupPallet = async (barcode) => {
    if (!barcode) return;

    setLoading(true);
    setMessage(null);
    setPalletInfo(null);
    setOutputInfo(null);

    try {
      if (isOutputBarcode(barcode)) {
        const response = await packingAPI.getOutputByBarcode(barcode);
        setOutputInfo(response.data);
        setMessage({
          type: 'success',
          text: 'გამოსავლის შტრიხკოდი ნაპოვნია! აირჩიეთ ოთახი.',
        });
      } else {
        const response = await receivingAPI.getPalletByBarcode(barcode);
        setPalletInfo(response.data);
        setMessage({
          type: 'success',
          text: 'პალეტი ნაპოვნია! აირჩიეთ ოთახი.',
        });
      }
    } catch (error) {
      setMessage({
        type: 'error',
        text: isOutputBarcode(barcode) ? 'გამოსავლის შტრიხკოდი ვერ მოიძებნა' : 'პალეტის შტრიხკოდი ვერ მოიძებნა',
      });
      setPalletInfo(null);
      setOutputInfo(null);
    } finally {
      setLoading(false);
    }
  };

  const handleManualLookup = (e) => {
    e.preventDefault();
    lookupPallet(scannedBarcode);
  };

  const handleReceivePallet = async () => {
    if (!scannedBarcode || !selectedRoom) {
      setMessage({ type: 'error', text: 'გთხოვთ აირჩიოთ ოთახი' });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      if (outputInfo) {
        await coldStorageAPI.receiveOutput({
          barcode: scannedBarcode,
          room_number: selectedRoom,
        });
        setMessage({
          type: 'success',
          text: `გამოსავალი მიღებულია ოთახ ${selectedRoom}-ში`,
        });
      } else {
        await coldStorageAPI.receivePallet({
          barcode: scannedBarcode,
          room_number: selectedRoom,
        });
        setMessage({
          type: 'success',
          text: `პალეტი მიღებულია ოთახ ${selectedRoom}-ში`,
        });
      }

      setScannedBarcode('');
      setPalletInfo(null);
      setOutputInfo(null);
      setSelectedRoom('');
      loadInventory();
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'სამაცივრეში მიღება ვერ მოხერხდა',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleMoveToPacking = async (barcode) => {
    if (!confirm(`გადაიტანოთ პალეტი ${barcode} შეფუთვის ზონაში?`)) return;

    setLoading(true);
    setMessage(null);

    try {
      await coldStorageAPI.moveToPacking(barcode);
      setMessage({
        type: 'success',
        text: `პალეტი ${barcode} გადაიტანა შეფუთვის ზონაში`,
      });

      await loadInventory();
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

  const handleMoveOutputToExport = async (barcode) => {
    if (!confirm(`მოინიშნოს გამოსავალი ${barcode} ექსპორტისთვის მზადად?\n\nეს ამოიღებს მას სამაცივრო მარაგიდან.`)) return;

    setLoading(true);
    setMessage(null);

    try {
      await coldStorageAPI.moveOutputToExport(barcode);

      setMessage({
        type: 'success',
        text: `გამოსავალი ${barcode} მონიშნულია ექსპორტისთვის მზადად`,
      });

      await loadInventory();
    } catch (error) {
      console.error('Error moving output to export:', error);
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `გამოსავლის ${barcode} ექსპორტში გადატანა ვერ მოხერხდა`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleMovePalletToExport = async (barcode) => {
    if (!confirm(`მოინიშნოს პალეტი ${barcode} ექსპორტისთვის მზადად?\n\nეს ამოიღებს მას სამაცივრო მარაგიდან.`)) return;

    setLoading(true);
    setMessage(null);

    try {
      await coldStorageAPI.movePalletToExport(barcode);

      setMessage({
        type: 'success',
        text: `პალეტი ${barcode} მონიშნულია ექსპორტისთვის მზადად`,
      });

      await loadInventory();
    } catch (error) {
      console.error('Error moving pallet to export:', error);
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `პალეტის ${barcode} ექსპორტში გადატანა ვერ მოხერხდა`,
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
          body { font-family: Arial, sans-serif; padding: 20px; text-align: center; }
          .label-container { border: 2px solid #000; padding: 20px; display: inline-block; background: white; }
          .label-title { font-size: 20px; font-weight: bold; margin-bottom: 15px; }
          .label-info { margin: 10px 0; font-size: 14px; }
          .label-info strong { display: inline-block; width: 120px; text-align: right; margin-right: 10px; }
          svg { margin: 15px 0; }
          @media print { body { margin: 0; padding: 10px; } }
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
          <div class="label-info"><strong>მდებარეობა:</strong> ${pallet.current_location}</div>
        </div>
        <script>
          JsBarcode("#barcode", "${pallet.barcode}", {
            format: "CODE128", width: 2, height: 60, displayValue: true, fontSize: 16, margin: 10
          });
          setTimeout(() => { window.print(); }, 500);
        </script>
      </body>
      </html>
    `);

    printWindow.document.close();
  };

  const handlePrintOutputLabel = (output) => {
    const printWindow = window.open('', '', 'width=1000,height=600');

    const outputTypeLabels = {
      'P': 'შეფუთული',
      'S': 'დახარისხებული',
      'SP': 'დახ. და შეფ.',
      'W': 'ნარჩენი'
    };

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>გამოსავლის ეტიკეტი - ${output.barcode}</title>
        <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
        <style>
          body { font-family: Arial, sans-serif; padding: 10px; text-align: center; }
          .label-container { border: 2px solid #000; padding: 15px; display: inline-block; background: white; max-width: 100%; box-sizing: border-box; }
          .label-title { font-size: 18px; font-weight: bold; margin-bottom: 10px; color: #2c3e50; }
          .label-info { margin: 8px 0; font-size: 12px; }
          .label-info strong { display: inline-block; width: 100px; text-align: right; margin-right: 8px; }
          svg { margin: 10px 0; max-width: 100%; height: auto; }
          .output-type { font-size: 16px; font-weight: bold; color: #e74c3c; margin: 8px 0; }
          @media print { body { margin: 0; padding: 5px; } .label-container { page-break-inside: avoid; } }
        </style>
      </head>
      <body>
        <div class="label-container">
          <div class="label-title">გამოსავლის შტრიხკოდი</div>
          <div class="output-type">${outputTypeLabels[output.output_type] || output.output_type}</div>
          <svg id="barcode"></svg>
          <div class="label-info"><strong>შტრიხკოდი:</strong> ${output.barcode}</div>
          <div class="label-info"><strong>წონა:</strong> ${output.weight_kg} კგ</div>
          <div class="label-info"><strong>ერთეულები:</strong> ${output.unit_count || 'N/A'} ${output.unit_type || ''}</div>
          <div class="label-info"><strong>პარტია:</strong> ${output.batch_id || 'N/A'}</div>
          <div class="label-info"><strong>სტატუსი:</strong> სამაცივრეში</div>
        </div>
        <script>
          const barcodeText = "${output.barcode}";
          const barcodeLength = barcodeText.length;
          let barcodeWidth = 2;
          if (barcodeLength > 25) barcodeWidth = 1.2;
          if (barcodeLength > 30) barcodeWidth = 1;
          if (barcodeLength > 35) barcodeWidth = 0.8;
          JsBarcode("#barcode", barcodeText, {
            format: "CODE128", width: barcodeWidth, height: 50, displayValue: true, fontSize: 14, margin: 5
          });
          setTimeout(() => { window.print(); }, 500);
        </script>
      </body>
      </html>
    `);

    printWindow.document.close();
  };

  return (
    <div>
      <div className="page-header">
        <h2>სამაცივრე კამერები</h2>
        <p>სამაცივრეში პალეტების და გამოსავლების მიღება შტრიხკოდის სკანირებით</p>
      </div>

      {scannerActive && (
        <div className="alert alert-info">
          📷 შტრიხკოდის სკანერი აქტიურია. დაასკანირეთ პალეტი ან გამოსავლის შტრიხკოდი.
        </div>
      )}

      {message && (
        <div className={`alert alert-${message.type === 'success' ? 'success' : 'error'}`}>
          {message.text}
        </div>
      )}

      <div className="card">
        <div className="card-header">შტრიხკოდის სკანირება ან შეყვანა</div>

        <form onSubmit={handleManualLookup}>
          <div className="form-group">
            <label htmlFor="barcode">პალეტის ან გამოსავლის შტრიხკოდი</label>
            <input
              type="text"
              id="barcode"
              className="scanner-input"
              value={scannedBarcode}
              onChange={(e) => setScannedBarcode(e.target.value)}
              placeholder="დაასკანირეთ ან ხელით შეიყვანეთ..."
              data-scanner-input="true"
              autoFocus
            />
            <small>სკანერით ან ხელით შეყვანა (მხარს უჭერს პალეტებს და გამოსავლებს)</small>
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            🔍 შტრიხკოდის ძიება
          </button>
        </form>

        {loading && (
          <div className="loading" style={{ padding: '20px' }}>
            <div className="spinner"></div>
          </div>
        )}

        {palletInfo && (
          <div style={{ marginTop: '20px', padding: '15px', background: '#f8f9fa', borderRadius: '5px' }}>
            <h4>პალეტის ინფორმაცია</h4>
            <table>
              <tbody>
                <tr><td><strong>შტრიხკოდი:</strong></td><td className="barcode-display">{palletInfo.barcode}</td></tr>
                <tr><td><strong>კომბინაციის კოდი:</strong></td><td>{palletInfo.combination_code}</td></tr>
                <tr><td><strong>ლოტი:</strong></td><td>{palletInfo.lot_number}</td></tr>
                <tr><td><strong>ჯიში:</strong></td><td>{palletInfo.variety}</td></tr>
                <tr><td><strong>მოკრეფის თარ.:</strong></td><td>{palletInfo.harvest_date}</td></tr>
                <tr><td><strong>მიმდინარე წონა:</strong></td><td>{palletInfo.current_weight_kg} კგ</td></tr>
                <tr>
                  <td><strong>სტატუსი:</strong></td>
                  <td>
                    <span className={`badge badge-${palletInfo.status === 'received' ? 'info' : 'warning'}`}>
                      {palletInfo.status}
                    </span>
                  </td>
                </tr>
                {palletInfo.current_location && (
                  <tr><td><strong>მდებარეობა:</strong></td><td>{palletInfo.current_location}</td></tr>
                )}
              </tbody>
            </table>

            <div className="form-group" style={{ marginTop: '15px' }}>
              <label htmlFor="room">სამაცივრო ოთახი *</label>
              <select
                id="room"
                value={selectedRoom}
                onChange={(e) => setSelectedRoom(e.target.value)}
                required
              >
                <option value="">ოთახი...</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.room_number}>
                    ოთახი {room.room_number} - {room.room_name}
                  </option>
                ))}
              </select>
            </div>

            <button
              className="btn btn-success"
              onClick={handleReceivePallet}
              disabled={!selectedRoom || loading}
            >
              ✅ პალეტის სამაცივრეში მიღება
            </button>
          </div>
        )}

        {outputInfo && (
          <div style={{ marginTop: '20px', padding: '15px', background: '#e8f4f8', borderRadius: '5px', border: '2px solid #17a2b8' }}>
            <h4>გამოსავლის შტრიხკოდის ინფორმაცია</h4>
            <table>
              <tbody>
                <tr><td><strong>შტრიხკოდი:</strong></td><td className="barcode-display">{outputInfo.output_barcode}</td></tr>
                <tr>
                  <td><strong>გამოსავლის ტიპი:</strong></td>
                  <td>
                    <span className="badge badge-success">
                      {outputInfo.output_type === 'P' ? 'შეფუთული' :
                       outputInfo.output_type === 'S' ? 'დახარისხებული' :
                       outputInfo.output_type === 'SP' ? 'დახ. და შეფ.' :
                       outputInfo.output_type === 'W' ? 'ნარჩენი' : outputInfo.output_type}
                    </span>
                  </td>
                </tr>
                <tr><td><strong>წონა:</strong></td><td>{outputInfo.weight_kg} კგ</td></tr>
                {outputInfo.unit_count && (
                  <tr><td><strong>ერთეულები:</strong></td><td>{outputInfo.unit_count} {outputInfo.unit_type}</td></tr>
                )}
                <tr><td><strong>პარტიის ID:</strong></td><td>{outputInfo.batch.unique_id}</td></tr>
                <tr><td><strong>შეფუთვის თარ.:</strong></td><td>{outputInfo.batch.packing_date}</td></tr>
                <tr><td><strong>კომბინაციები:</strong></td><td>{outputInfo.batch.combo_list}</td></tr>
              </tbody>
            </table>

            <div style={{ marginTop: '15px', padding: '10px', background: '#fff', borderRadius: '5px', fontSize: '14px' }}>
              <strong>წყარო პალეტები:</strong>
              <ul style={{ marginTop: '8px', paddingLeft: '20px' }}>
                {outputInfo.source_pallets?.map((pallet, idx) => (
                  <li key={idx}>
                    {pallet.combination_code} - {pallet.variety} (ლოტი: {pallet.lot_number}) - {pallet.used_kg} კგ
                  </li>
                ))}
              </ul>
            </div>

            <div className="form-group" style={{ marginTop: '15px' }}>
              <label htmlFor="room">სამაცივრო ოთახი *</label>
              <select
                id="room"
                value={selectedRoom}
                onChange={(e) => setSelectedRoom(e.target.value)}
                required
              >
                <option value="">ოთახი...</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.room_number}>
                    ოთახი {room.room_number} - {room.room_name}
                  </option>
                ))}
              </select>
            </div>

            <button
              className="btn btn-success"
              onClick={handleReceivePallet}
              disabled={!selectedRoom || loading}
            >
              ✅ გამოსავლის სამაცივრეში მიღება
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header flex-between">
          <span>მიმდინარე სამაცივრო მარაგი</span>
          <button
            className="btn btn-secondary"
            onClick={loadInventory}
            disabled={loading}
          >
            {loading ? '⏳ იტვირთება...' : '🔄 განახლება'}
          </button>
        </div>

        {loading && inventory.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center' }}>
            <div className="spinner"></div>
            <p>მარაგი იტვირთება...</p>
          </div>
        ) : inventory.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>
            <p>📦 სამაცივრეში პალეტები არ არის</p>
            <p style={{ fontSize: '14px', marginTop: '10px' }}>
              პალეტები გამოჩნდება სამაცივრო ოთახებში მიღების შემდეგ
            </p>
          </div>
        ) : (
          inventory.map((room) => (
            <div key={room.room} style={{ marginBottom: '15px', border: '1px solid #dee2e6', borderRadius: '8px', overflow: 'hidden' }}>
              <div
                onClick={() => toggleRoom(room.room)}
                style={{
                  padding: '15px 20px',
                  background: expandedRooms[room.room] ? '#007bff' : '#f8f9fa',
                  color: expandedRooms[room.room] ? 'white' : '#495057',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontWeight: 'bold',
                  transition: 'all 0.3s ease',
                  userSelect: 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                  <span style={{ fontSize: '20px' }}>
                    {expandedRooms[room.room] ? '▼' : '▶'}
                  </span>
                  <span style={{ fontSize: '16px' }}>{room.room}</span>
                </div>
                <div style={{ display: 'flex', gap: '20px', fontSize: '14px' }}>
                  <span>📦 {room.total_pallets} პალეტი</span>
                  <span>🏷️ {room.total_outputs || 0} გამოსავალი</span>
                  <span>⚖️ {room.total_weight_kg} კგ</span>
                </div>
              </div>

              {expandedRooms[room.room] && (
                <div style={{ padding: '20px', background: 'white' }}>
                  {room.pallets && room.pallets.length > 0 && (
                    <div style={{ marginBottom: '20px' }}>
                      <h5 style={{ marginBottom: '10px', color: '#495057' }}>📦 პალეტები ({room.pallets.length})</h5>
                      <div className="table-container">
                        <table>
                          <thead>
                            <tr>
                              <th>შტრიხკოდი</th>
                              <th>კომბინაცია</th>
                              <th>ჯიში</th>
                              <th>ლოტი</th>
                              <th>მოკრეფის თარ.</th>
                              <th>წონა (კგ)</th>
                              <th>მოქმედებები</th>
                            </tr>
                          </thead>
                          <tbody>
                            {room.pallets.map((pallet) => (
                              <tr key={pallet.barcode}>
                                <td className="barcode-display" style={{ fontSize: '12px' }}>{pallet.barcode}</td>
                                <td>{pallet.combination_code}</td>
                                <td>{pallet.variety}</td>
                                <td>{pallet.lot_number}</td>
                                <td>{pallet.harvest_date}</td>
                                <td>{pallet.current_weight_kg}</td>
                                <td>
                                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                    <button
                                      className="btn btn-primary"
                                      style={{ fontSize: '12px', padding: '5px 10px' }}
                                      onClick={() => handleMoveToPacking(pallet.barcode)}
                                      disabled={loading}
                                    >
                                      → შეფუთვა
                                    </button>
                                    <button
                                      className="btn btn-success"
                                      style={{ fontSize: '12px', padding: '5px 10px' }}
                                      onClick={() => handleMovePalletToExport(pallet.barcode)}
                                      disabled={loading}
                                    >
                                      📤 ექსპორტი
                                    </button>
                                    <button
                                      className="btn btn-secondary"
                                      style={{ fontSize: '12px', padding: '5px 10px' }}
                                      onClick={() => handlePrintPalletLabel(pallet)}
                                      disabled={loading}
                                    >
                                      🖨️ ეტიკეტი
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {room.outputs && room.outputs.length > 0 && (
                    <div>
                      <h5 style={{ marginBottom: '10px', color: '#495057' }}>🏷️ გამოსავლის შტრიხკოდები ({room.outputs.length})</h5>
                      <div className="table-container">
                        <table>
                          <thead>
                            <tr>
                              <th>შტრიხკოდი</th>
                              <th>ტიპი</th>
                              <th>წონა (კგ)</th>
                              <th>ერთეულები</th>
                              <th>პარტიის ID</th>
                              <th>მოქმედებები</th>
                            </tr>
                          </thead>
                          <tbody>
                            {room.outputs.map((output) => (
                              <tr key={output.barcode}>
                                <td className="barcode-display" style={{ fontSize: '12px' }}>{output.barcode}</td>
                                <td>
                                  <span className="badge badge-success" style={{ fontSize: '11px' }}>
                                    {output.output_type}
                                  </span>
                                </td>
                                <td>{output.weight_kg}</td>
                                <td>
                                  {output.unit_count ? `${output.unit_count} ${output.unit_type}` : '-'}
                                </td>
                                <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                                  {output.batch_id || '-'}
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                    <button
                                      className="btn btn-success"
                                      style={{ fontSize: '12px', padding: '5px 10px' }}
                                      onClick={() => handleMoveOutputToExport(output.barcode)}
                                      disabled={loading}
                                    >
                                      📤 ექსპორტისთვის
                                    </button>
                                    <button
                                      className="btn btn-secondary"
                                      style={{ fontSize: '12px', padding: '5px 10px' }}
                                      onClick={() => handlePrintOutputLabel(output)}
                                      disabled={loading}
                                    >
                                      🖨️ ეტიკეტი
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default ColdStorage;
