import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../services/AuthContext';
import { packingAPI, receivingAPI, coldStorageAPI, masterDataAPI } from '../services/api';
import barcodeScanner from '../utils/barcodeScanner';
import OutputBarcodes from '../components/OutputBarcodes';

const Packing = () => {
  const { user } = useAuth();
  const [inputs, setInputs] = useState([]);
  const [outputs, setOutputs] = useState([]);
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [createdBatch, setCreatedBatch] = useState(null);
  const [recentBatches, setRecentBatches] = useState([]);
  const [showBatches, setShowBatches] = useState(false);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batchStartDate, setBatchStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().split('T')[0];
  });
  const [batchEndDate, setBatchEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [availablePallets, setAvailablePallets] = useState([]);
  const [showAvailablePallets, setShowAvailablePallets] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [showRoomSelector, setShowRoomSelector] = useState(false);
  const [roomSelectionCallback, setRoomSelectionCallback] = useState(null);

  const [batchData, setBatchData] = useState({
    packing_date: new Date().toISOString().split('T')[0],
    packing_time: new Date().toTimeString().slice(0, 5),
    responsible_employee: user?.internal_number || 1,
  });

  const availablePalletsRef = useRef([]);
  const inputsRef = useRef([]);

  useEffect(() => { availablePalletsRef.current = availablePallets; }, [availablePallets]);
  useEffect(() => { inputsRef.current = inputs; }, [inputs]);

  useEffect(() => {
    barcodeScanner.start();
    loadRooms();
    loadAvailablePallets();

    const unsubscribe = barcodeScanner.onScan((barcode) => {
      setScannedBarcode(barcode);
      addInputPallet(barcode);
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

  const addInputPallet = async (barcode) => {
    if (!barcode) {
      setMessage({ type: 'error', text: 'არასწორი შტრიხკოდი' });
      return;
    }

    const currentAvailable = availablePalletsRef.current;
    const currentInputs = inputsRef.current;

    const existingInAvailable = currentAvailable.find((p) => p.barcode === barcode);
    if (existingInAvailable) {
      setMessage({
        type: 'warning',
        text: `⚠️ გაფრთხილება: პალეტი ${barcode} უკვე არის ხელმისაწვდომ სიაში! (${existingInAvailable.variety}, ${existingInAvailable.current_weight_kg} კგ)`,
      });
      setScannedBarcode('');
      return;
    }

    const existingInBatch = currentInputs.find((inp) => inp.barcode === barcode);
    if (existingInBatch) {
      setMessage({
        type: 'warning',
        text: `⚠️ გაფრთხილება: პალეტი ${barcode} უკვე არის ამ პარტიაში! (${existingInBatch.variety}, ${existingInBatch.used_kg} კგ)`,
      });
      setScannedBarcode('');
      return;
    }

    try {
      const response = await receivingAPI.getPalletByBarcode(barcode);
      const pallet = response.data;

      if (!pallet.current_weight_kg || pallet.current_weight_kg <= 0) {
        setMessage({
          type: 'error',
          text: `პალეტს ${barcode} ხელმისაწვდომი წონა არ აქვს (${pallet.current_weight_kg || 0} კგ).`
        });
        setScannedBarcode('');
        return;
      }

      if (pallet.status === 'consumed') {
        setMessage({
          type: 'error',
          text: `პალეტი ${barcode} სრულად მოხმარებულია.`
        });
        setScannedBarcode('');
        return;
      }

      if (pallet.status !== 'in_packing') {
        await coldStorageAPI.moveToPacking(barcode);
      }

      setAvailablePallets(prev => [{ ...pallet, status: 'in_packing', current_location: 'packing_area' }, ...prev]);

      setShowAvailablePallets(true);

      setMessage({
        type: 'success',
        text: `✅ პალეტი ${barcode} დაემატა ხელმისაწვდომ სიაში: ${pallet.current_weight_kg} კგ (${pallet.variety})`
      });
      setScannedBarcode('');
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'პალეტი ვერ მოიძებნა ან სტატუსის განახლება ვერ მოხერხდა',
      });
    }
  };

  const updateInputKg = (index, value) => {
    const newInputs = [...inputs];
    newInputs[index].used_kg = parseInt(value) || 0;
    setInputs(newInputs);
  };

  const removeInput = (index) => {
    setInputs(inputs.filter((_, i) => i !== index));
  };

  const addOutput = () => {
    setOutputs([
      ...outputs,
      {
        output_type: 'P',
        weight_kg: '',
        unit_count: '',
        unit_type: 'CL',
      },
    ]);
  };

  const updateOutput = (index, field, value) => {
    const newOutputs = [...outputs];
    newOutputs[index][field] = value;
    setOutputs(newOutputs);
  };

  const removeOutput = (index) => {
    setOutputs(outputs.filter((_, i) => i !== index));
  };

  const getTotalInputKg = () => {
    return inputs.reduce((sum, inp) => sum + (parseInt(inp.used_kg) || 0), 0);
  };

  const getTotalOutputKg = () => {
    return outputs.reduce((sum, out) => sum + (parseInt(out.weight_kg) || 0), 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const totalInput = getTotalInputKg();
    const totalOutput = getTotalOutputKg();

    if (totalInput !== totalOutput) {
      setMessage({
        type: 'error',
        text: `წონების შეუსაბამობა: ${totalInput}კგ შეყვანა vs ${totalOutput}კგ გამოსავალი. სხვაობა: ${totalInput - totalOutput}კგ. დაამატეთ ნარჩენი გამოსავალი.`,
      });
      return;
    }

    if (inputs.length === 0 || outputs.length === 0) {
      setMessage({ type: 'error', text: 'დაამატეთ მინიმუმ ერთი შეყვანა და ერთი გამოსავალი' });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const response = await packingAPI.createBatch({
        ...batchData,
        inputs: inputs.map((inp) => ({
          barcode: inp.barcode,
          used_kg: parseInt(inp.used_kg),
        })),
        outputs: outputs.map((out) => ({
          output_type: out.output_type,
          weight_kg: parseInt(out.weight_kg),
          unit_count: out.unit_count ? parseInt(out.unit_count) : undefined,
          unit_type: out.unit_type,
        })),
      });

      setMessage({
        type: 'success',
        text: `შეფუთვის პარტია ${response.data.batch.unique_id} წარმატებით შეიქმნა!`,
      });

      setCreatedBatch(response.data.batch);

      setInputs([]);
      setOutputs([]);

      if (showAvailablePallets) {
        await loadAvailablePallets();
      }

      await loadRecentBatches(batchStartDate, batchEndDate);

      setShowBatches(true);
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'პარტიის შექმნა ვერ მოხერხდა',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadRecentBatches = async (startDate, endDate) => {
    setBatchesLoading(true);
    try {
      const response = await packingAPI.getBatches({
        start_date: startDate,
        end_date: endDate,
      });

      const sortedBatches = response.data.sort((a, b) => {
        const dateTimeA = new Date(`${a.packing_date}T${a.packing_time}`);
        const dateTimeB = new Date(`${b.packing_date}T${b.packing_time}`);
        return dateTimeB - dateTimeA;
      });

      const batchesWithDetails = await Promise.all(
        sortedBatches.slice(0, 20).map(async (batch) => {
          try {
            const details = await packingAPI.getBatch(batch.unique_id);
            return details.data;
          } catch {
            return null;
          }
        })
      );

      setRecentBatches(batchesWithDetails.filter(b => b !== null));
    } catch (error) {
      console.error('Error loading recent batches:', error);
    } finally {
      setBatchesLoading(false);
    }
  };

  const openRoomSelector = (callback) => {
    setRoomSelectionCallback(() => callback);
    setShowRoomSelector(true);
  };

  const handleRoomSelected = async (roomNumber) => {
    setShowRoomSelector(false);
    if (roomSelectionCallback) {
      await roomSelectionCallback(roomNumber);
      setRoomSelectionCallback(null);
    }
  };

  const handleTransferToColdStorage = async (palletBarcode) => {
    if (!confirm(`გადაიტანოთ პალეტი ${palletBarcode} სამაცივრეში?`)) return;

    openRoomSelector(async (roomNumber) => {
      try {
        await coldStorageAPI.receivePallet({
          barcode: palletBarcode,
          room_number: roomNumber,
        });

        setMessage({
          type: 'success',
          text: `პალეტი ${palletBarcode} გადაიტანა ოთახ ${roomNumber}-ში`,
        });

        loadRecentBatches(batchStartDate, batchEndDate);
      } catch (error) {
        setMessage({
          type: 'error',
          text: error.response?.data?.error || 'პალეტის გადატანა ვერ მოხერხდა',
        });
      }
    });
  };

  const handleTransferOutputToColdStorage = async (outputBarcode) => {
    openRoomSelector(async (roomNumber) => {
      setLoading(true);
      setMessage(null);

      try {
        await coldStorageAPI.receiveOutput({
          barcode: outputBarcode,
          room_number: roomNumber,
        });

        setMessage({
          type: 'success',
          text: `გამოსავალი ${outputBarcode} გადაიტანა სამაცივრო ოთახ ${roomNumber}-ში`,
        });

        await loadRecentBatches(batchStartDate, batchEndDate);
      } catch (error) {
        console.error('Error transferring output:', error);
        setMessage({
          type: 'error',
          text: error.response?.data?.error || `გამოსავლის ${outputBarcode} გადატანა ვერ მოხერხდა`,
        });
      } finally {
        setLoading(false);
      }
    });
  };

  const handleDeleteOutput = async (outputBarcode) => {
    if (!confirm(`დარწმუნებული ხართ, რომ გსურთ გამოსავლის ${outputBarcode} წაშლა?\n\nეს მოქმედება შეუქცევადია.`)) {
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      await packingAPI.deleteOutput(outputBarcode);

      setMessage({
        type: 'success',
        text: `გამოსავალი ${outputBarcode} წაშლილია`,
      });

      await loadRecentBatches(batchStartDate, batchEndDate);
    } catch (error) {
      console.error('Error deleting output:', error);
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `გამოსავლის ${outputBarcode} წაშლა ვერ მოხერხდა`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleTransferAllOutputs = async (outputs) => {
    if (!outputs || outputs.length === 0) {
      setMessage({ type: 'error', text: 'გამოსავლები არ არის' });
      return;
    }

    const availableOutputs = outputs.filter(output =>
      !output.status || output.status === 'ready'
    );

    if (availableOutputs.length === 0) {
      setMessage({ type: 'error', text: 'ყველა გამოსავალი უკვე გადაიტანა სამაცივრეში' });
      return;
    }

    if (availableOutputs.length < outputs.length) {
      const alreadyTransferred = outputs.length - availableOutputs.length;
      if (!confirm(`${alreadyTransferred} გამოსავალი უკვე გადაიტანეს. გადაიტანოთ დარჩენილი ${availableOutputs.length}?`)) {
        return;
      }
    }

    if (!confirm(`გადაიტანოთ ${availableOutputs.length} გამოსავალი სამაცივრეში?`)) {
      return;
    }

    openRoomSelector(async (roomNumber) => {
      setLoading(true);
      setMessage(null);

      let successCount = 0;
      let failedOutputs = [];

      for (const output of availableOutputs) {
        try {
          await coldStorageAPI.receiveOutput({
            barcode: output.barcode,
            room_number: roomNumber,
          });
          successCount++;
        } catch (error) {
          console.error(`Error transferring output ${output.barcode}:`, error);
          failedOutputs.push(output.barcode);
        }
      }

      if (failedOutputs.length === 0) {
        setMessage({
          type: 'success',
          text: `ყველა ${successCount} გამოსავალი გადაიტანა სამაცივრო ოთახ ${roomNumber}-ში`,
        });
      } else {
        setMessage({
          type: 'error',
          text: `გადაიტანეს ${successCount} გამოსავალი. შეცდომა: ${failedOutputs.join(', ')}`,
        });
      }

      await loadRecentBatches(batchStartDate, batchEndDate);
      setLoading(false);
    });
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
          <div class="label-info"><strong>ერთეულები:</strong> ${output.unit_count ? output.unit_count + ' ' + (output.unit_type || '') : 'N/A'}</div>
          <div class="label-info"><strong>პარტია:</strong> #${output.batch_unique_id}</div>
          <div class="label-info"><strong>სტატუსი:</strong> ${output.status || 'მზადაა'}</div>
        </div>
        <script>
          const barcodeText = "${output.barcode}";
          const barcodeLength = barcodeText.length;
          let barcodeWidth = 1;
          if (barcodeLength > 20) barcodeWidth = 0.8;
          if (barcodeLength > 25) barcodeWidth = 0.6;
          if (barcodeLength > 30) barcodeWidth = 0.5;
          if (barcodeLength > 35) barcodeWidth = 0.4;
          JsBarcode("#barcode", barcodeText, {
            format: "CODE128", width: barcodeWidth, height: 40, displayValue: true, fontSize: 10, margin: 3
          });
          setTimeout(() => { window.print(); }, 500);
        </script>
      </body>
      </html>
    `);

    printWindow.document.close();
  };

  const loadAvailablePallets = async () => {
    try {
      const response = await receivingAPI.getPallets({ status: 'in_packing' });

      const filtered = response.data.filter(
        pallet => !inputs.some(inp => inp.barcode === pallet.barcode)
      );

      setAvailablePallets(filtered);
    } catch (error) {
      console.error('Error loading available pallets:', error);
      setMessage({
        type: 'error',
        text: 'ხელმისაწვდომი პალეტების ჩატვირთვა ვერ მოხერხდა',
      });
    }
  };

  const addPalletFromAvailable = async (barcode) => {
    if (inputs.some(inp => inp.barcode === barcode)) {
      setMessage({
        type: 'error',
        text: `პალეტი ${barcode} უკვე პარტიაშია`,
      });
      return;
    }

    try {
      const response = await receivingAPI.getPalletByBarcode(barcode);
      const pallet = response.data;

      if (!pallet.current_weight_kg || pallet.current_weight_kg <= 0) {
        setMessage({
          type: 'error',
          text: `პალეტს ${barcode} ხელმისაწვდომი წონა არ აქვს (${pallet.current_weight_kg || 0} კგ)`,
        });
        return;
      }

      if (pallet.status === 'consumed') {
        setMessage({
          type: 'error',
          text: `პალეტი ${barcode} სრულად მოხმარებულია`,
        });
        return;
      }

      setInputs([
        ...inputs,
        {
          barcode: pallet.barcode,
          combination_code: pallet.combination_code,
          variety: pallet.variety,
          lot_number: pallet.lot_number,
          harvest_date: pallet.harvest_date,
          available_kg: pallet.current_weight_kg,
          used_kg: pallet.current_weight_kg,
        },
      ]);

      setMessage({
        type: 'success',
        text: `პალეტი ${barcode} დაემატა პარტიას (${pallet.current_weight_kg} კგ)`,
      });

      setAvailablePallets(prev => prev.filter(p => p.barcode !== barcode));
    } catch (error) {
      console.error('Error adding pallet:', error);
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `პალეტის ${barcode} დამატება ვერ მოხერხდა`,
      });
    }
  };

  const removePalletFromAvailable = async (barcode) => {
    if (!confirm(
      `დაბრუნდეს პალეტი ${barcode} შეფუთვის ზონიდან?\n\n` +
      `ის დაბრუნდება სამაცივრეში (თუ იქ იყო) ან მიღების ზონაში.`
    )) return;

    setLoading(true);
    try {
      const response = await coldStorageAPI.returnFromPacking(barcode);
      setAvailablePallets(prev => prev.filter(p => p.barcode !== barcode));
      setInputs(prev => prev.filter(inp => inp.barcode !== barcode));
      setMessage({
        type: 'success',
        text: response.data.message,
      });
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `პალეტის ${barcode} დაბრუნება ვერ მოხერხდა`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleMovePalletToColdStorage = async (barcode) => {
    openRoomSelector(async (roomNumber) => {
      setLoading(true);
      setMessage(null);

      try {
        await coldStorageAPI.receivePallet({
          barcode: barcode,
          room_number: roomNumber,
        });

        setMessage({
          type: 'success',
          text: `პალეტი ${barcode} გადაიტანა სამაცივრო ოთახ ${roomNumber}-ში`,
        });

        setAvailablePallets(prev => prev.filter(p => p.barcode !== barcode));
      } catch (error) {
        console.error('Error moving to cold storage:', error);
        setMessage({
          type: 'error',
          text: error.response?.data?.error || `პალეტის ${barcode} სამაცივრეში გადატანა ვერ მოხერხდა`,
        });
      } finally {
        setLoading(false);
      }
    });
  };

  return (
    <div>
      <div className="page-header">
        <h2>სორტირება და შეფუთვა</h2>
        <p>შეფუთვის პარტიების შექმნა მრავალი შეყვანა პალეტით</p>
      </div>

      <div className="alert alert-info">
        📷 დაასკანირეთ პალეტის შტრიხკოდები შეყვანებად დასამატებლად
      </div>

      {message && (
        <div className={`alert alert-${
          message.type === 'success' ? 'success' :
          message.type === 'warning' ? 'warning' :
          'error'
        }`}>
          {message.text}
        </div>
      )}

      {createdBatch && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 2000,
          padding: '20px',
          overflowY: 'auto'
        }}>
          <div style={{
            background: 'white',
            borderRadius: '12px',
            padding: '30px',
            maxWidth: '1200px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            position: 'relative',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '20px',
              borderBottom: '2px solid #28a745',
              paddingBottom: '15px'
            }}>
              <h3 style={{ margin: 0, color: '#28a745' }}>
                ✅ პარტია {createdBatch.unique_id} წარმატებით შეიქმნა!
              </h3>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => setCreatedBatch(null)}
                style={{ fontSize: '16px', padding: '10px 25px', fontWeight: 'bold' }}
              >
                ✓ დახურვა და შეფუთვაზე დაბრუნება
              </button>
            </div>

            <OutputBarcodes
              outputs={createdBatch.outputs}
              batchId={createdBatch.unique_id}
              packingDate={createdBatch.packing_date}
            />

            <div style={{
              marginTop: '25px',
              padding: '15px',
              background: '#f8f9fa',
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => setCreatedBatch(null)}
                style={{ fontSize: '16px', padding: '12px 30px', fontWeight: 'bold' }}
              >
                ✓ დასრულება — შეფუთვის ეკრანზე დაბრუნება
              </button>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="card">
          <div className="card-header">პარტიის ინფორმაცია</div>
          <div className="form-row">
            <div className="form-group">
              <label>შეფუთვის თარიღი</label>
              <input
                type="date"
                value={batchData.packing_date}
                onChange={(e) => setBatchData({ ...batchData, packing_date: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>შეფუთვის დრო</label>
              <input
                type="time"
                value={batchData.packing_time}
                onChange={(e) => setBatchData({ ...batchData, packing_time: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>პასუხისმგებელი თანამშრომელი</label>
              <input
                type="number"
                value={batchData.responsible_employee}
                onChange={(e) =>
                  setBatchData({ ...batchData, responsible_employee: parseInt(e.target.value) })
                }
                required
              />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">📷 პალეტის შტრიხკოდის სკანირება</div>
          <div className="form-group">
            <label>პალეტის შტრიხკოდის სკანირება ან შეყვანა</label>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                className="scanner-input"
                value={scannedBarcode}
                onChange={(e) => setScannedBarcode(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addInputPallet(scannedBarcode);
                  }
                }}
                placeholder="დაასკანირეთ ან ხელით შეიყვანეთ..."
                data-scanner-input="true"
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => addInputPallet(scannedBarcode)}
                disabled={!scannedBarcode || loading}
              >
                ➕ პალეტის დამატება
              </button>
            </div>
            <small>სკანერით ან ხელით შეყვანა და "პალეტის დამატება"</small>
          </div>
        </div>

        <div className="card" style={{ marginTop: '20px', marginBottom: '20px' }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>📦 ხელმისაწვდომი პალეტები შეფუთვის ზონაში</span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowAvailablePallets(!showAvailablePallets)}
              style={{ fontSize: '14px', padding: '6px 15px' }}
            >
              {showAvailablePallets ? '🔼 დამალვა' : '🔽 პალეტების ჩვენება'}
            </button>
          </div>

          {showAvailablePallets && (
            <div style={{ padding: '15px' }}>
              {loading ? (
                <p style={{ textAlign: 'center', padding: '20px' }}>პალეტები იტვირთება...</p>
              ) : availablePallets.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px' }}>
                  <p style={{ color: '#666', marginBottom: '10px' }}>შეფუთვის ზონაში პალეტები არ არის</p>
                  <p style={{ fontSize: '14px', color: '#999' }}>
                    გადაიტანეთ პალეტები სამაცივრიდან ან დაასკანირეთ ახალი
                  </p>
                </div>
              ) : (
                <div>
                  <div style={{
                    marginBottom: '15px', padding: '12px',
                    background: '#e3f2fd', borderRadius: '6px', border: '1px solid #90caf9'
                  }}>
                    <strong style={{ color: '#1976d2' }}>ℹ️ {availablePallets.length} პალეტი მზადაა დამუშავებისთვის</strong>
                    <p style={{ fontSize: '13px', color: '#555', margin: '5px 0 0 0' }}>
                      დააჭირეთ "➕ პარტიაში დამატება" პალეტის ასარჩევად
                    </p>
                  </div>

                  <div style={{ overflowX: 'auto', maxHeight: '400px', overflowY: 'auto' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>შტრიხკოდი</th>
                          <th>კომბინაცია</th>
                          <th>ჯიში</th>
                          <th>ლოტის ნომ.</th>
                          <th>მოკრეფის თარ.</th>
                          <th>ხელმისაწვდომი წონა</th>
                          <th>მდებარეობა</th>
                          <th>მოქმედებები</th>
                        </tr>
                      </thead>
                      <tbody>
                        {availablePallets.map((pallet) => (
                          <tr key={pallet.id}>
                            <td style={{ fontFamily: 'monospace', fontWeight: 'bold', fontSize: '13px' }}>
                              {pallet.barcode}
                            </td>
                            <td>{pallet.combination_code}</td>
                            <td>{pallet.variety}</td>
                            <td>{pallet.lot_number}</td>
                            <td>{pallet.harvest_date}</td>
                            <td>
                              <span style={{
                                fontWeight: 'bold',
                                color: pallet.current_weight_kg > 0 ? '#28a745' : '#dc3545'
                              }}>
                                {pallet.current_weight_kg} კგ
                              </span>
                            </td>
                            <td>
                              <span className="badge badge-primary" style={{ fontSize: '11px' }}>
                                {pallet.current_location || 'შეფუთვის ზონა'}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-success"
                                  onClick={() => addPalletFromAvailable(pallet.barcode)}
                                  disabled={inputs.some(inp => inp.barcode === pallet.barcode) || pallet.current_weight_kg <= 0}
                                  style={{ fontSize: '12px', padding: '5px 12px' }}
                                >
                                  {inputs.some(inp => inp.barcode === pallet.barcode) ? '✓ დამატებულია' : '➕ პარტიაში'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-info"
                                  onClick={() => handleMovePalletToColdStorage(pallet.barcode)}
                                  disabled={loading}
                                  style={{ fontSize: '12px', padding: '5px 12px' }}
                                >
                                  ❄️ სამაცივრე
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-warning"
                                  onClick={() => removePalletFromAvailable(pallet.barcode)}
                                  disabled={loading}
                                  style={{ fontSize: '12px', padding: '5px 12px' }}
                                >
                                  ↩️ დაბრუნება
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div style={{
                    marginTop: '15px', padding: '10px',
                    background: '#fff3cd', borderRadius: '6px', border: '1px solid #ffc107', fontSize: '13px'
                  }}>
                    <strong>💡 რჩევა:</strong> აქ ნაჩვენები პალეტები გადმოიტანეს სამაცივრიდან ან ხელმისაწვდომია შეფუთვის ზონაში.
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header flex-between">
            <span>შეყვანა პალეტები ({inputs.length}) — სულ: {getTotalInputKg()} კგ</span>
          </div>

          {inputs.length > 0 && (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>შტრიხკოდი</th>
                    <th>კომბინაცია</th>
                    <th>ჯიში</th>
                    <th>ხელმისაწვდომი კგ</th>
                    <th>გამოყენებული კგ</th>
                    <th>მოქმედებები</th>
                  </tr>
                </thead>
                <tbody>
                  {inputs.map((inp, idx) => (
                    <tr key={idx}>
                      <td style={{ fontSize: '12px' }}>{inp.barcode}</td>
                      <td>{inp.combination_code}</td>
                      <td>{inp.variety}</td>
                      <td>{inp.available_kg}</td>
                      <td>
                        <input
                          type="number"
                          value={inp.used_kg}
                          onChange={(e) => updateInputKg(idx, e.target.value)}
                          style={{ width: '80px' }}
                          min="0"
                          max={inp.available_kg}
                          required
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ fontSize: '12px', padding: '5px 10px' }}
                          onClick={() => removeInput(idx)}
                        >
                          ამოღება
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header flex-between">
            <span>გამოსავლები ({outputs.length}) — სულ: {getTotalOutputKg()} კგ</span>
            <button type="button" className="btn btn-primary" onClick={addOutput}>
              + გამოსავლის დამატება
            </button>
          </div>

          {inputs.length > 0 && (
            <div style={{
              margin: '15px',
              padding: '20px',
              background: getTotalInputKg() - getTotalOutputKg() === 0 ? '#d4edda' :
                         getTotalInputKg() - getTotalOutputKg() > 0 ? '#fff3cd' : '#f8d7da',
              border: `2px solid ${getTotalInputKg() - getTotalOutputKg() === 0 ? '#28a745' :
                                   getTotalInputKg() - getTotalOutputKg() > 0 ? '#ffc107' : '#dc3545'}`,
              borderRadius: '8px'
            }}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '15px',
                textAlign: 'center'
              }}>
                <div>
                  <div style={{ fontSize: '12px', color: '#666', marginBottom: '5px' }}>სულ შეყვანა</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#0066cc' }}>{getTotalInputKg()} კგ</div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: '#666', marginBottom: '5px' }}>სულ გამოსავალი</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#28a745' }}>{getTotalOutputKg()} კგ</div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: '#666', marginBottom: '5px' }}>ნაშთი</div>
                  <div style={{
                    fontSize: '28px',
                    fontWeight: 'bold',
                    color: getTotalInputKg() - getTotalOutputKg() === 0 ? '#28a745' :
                           getTotalInputKg() - getTotalOutputKg() > 0 ? '#ff9800' : '#dc3545'
                  }}>
                    {getTotalInputKg() - getTotalOutputKg()} კგ
                  </div>
                  <div style={{ fontSize: '11px', color: '#666', marginTop: '5px', fontStyle: 'italic' }}>
                    {getTotalInputKg() - getTotalOutputKg() === 0 ? '✅ დაბალანსებულია — შეიძლება გაგზავნა' :
                     getTotalInputKg() - getTotalOutputKg() > 0 ? '⚠️ დაამატეთ გამოსავლები დასაბალანსებლად' :
                     '❌ გამოსავალი აჭარბებს შეყვანას — შეამოწმეთ წონები'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {outputs.map((out, idx) => (
            <div key={idx} style={{ padding: '15px', background: '#f8f9fa', marginBottom: '10px', borderRadius: '5px' }}>
              <div className="form-row">
                <div className="form-group">
                  <label>ტიპი</label>
                  <select
                    value={out.output_type}
                    onChange={(e) => updateOutput(idx, 'output_type', e.target.value)}
                    required
                  >
                    <option value="P">P — შეფუთული</option>
                    <option value="S">S — დახარისხებული</option>
                    <option value="SP">SP — დახ. და შეფ.</option>
                    <option value="W">W — ნარჩენი</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>წონა (კგ)</label>
                  <input
                    type="number"
                    value={out.weight_kg}
                    onChange={(e) => updateOutput(idx, 'weight_kg', e.target.value)}
                    min="0"
                    required
                  />
                </div>
                {(out.output_type === 'P' || out.output_type === 'SP') && (
                  <>
                    <div className="form-group">
                      <label>ერთეულების რაოდ.</label>
                      <input
                        type="number"
                        value={out.unit_count}
                        onChange={(e) => updateOutput(idx, 'unit_count', e.target.value)}
                        min="0"
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>ერთეულის ტიპი</label>
                      <select
                        value={out.unit_type}
                        onChange={(e) => updateOutput(idx, 'unit_type', e.target.value)}
                        required
                      >
                        <option value="CL">კლემშელი</option>
                        <option value="CT">კარტონი</option>
                        <option value="PN">პუნეტი</option>
                      </select>
                    </div>
                  </>
                )}
                <div className="form-group" style={{ display: 'flex', alignItems: 'end' }}>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => removeOutput(idx)}
                    style={{ fontSize: '14px', padding: '8px 15px' }}
                  >
                    🗑️ გამოსავლის ამოღება
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <button type="submit" className="btn btn-success" disabled={loading}>
          {loading ? 'იქმნება...' : '✅ შეფუთვის პარტიის შექმნა'}
        </button>
      </form>

      <div className="card" style={{ marginTop: '30px' }}>
        <div className="card-header flex-between">
          <span>შეფუთვის პარტიები</span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              if (!showBatches) {
                loadRecentBatches(batchStartDate, batchEndDate);
              }
              setShowBatches(!showBatches);
            }}
          >
            {showBatches ? 'დამალვა' : 'ჩვენება'}
          </button>
        </div>

        {showBatches && (
          <div style={{ padding: '15px' }}>
            <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-end', marginBottom: '15px', flexWrap: 'wrap' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '13px' }}>დან</label>
                <input
                  type="date"
                  value={batchStartDate}
                  onChange={(e) => setBatchStartDate(e.target.value)}
                  style={{ display: 'block' }}
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '13px' }}>მდე</label>
                <input
                  type="date"
                  value={batchEndDate}
                  onChange={(e) => setBatchEndDate(e.target.value)}
                  style={{ display: 'block' }}
                />
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => loadRecentBatches(batchStartDate, batchEndDate)}
                disabled={batchesLoading}
                style={{ padding: '8px 20px' }}
              >
                {batchesLoading ? 'იტვირთება...' : '🔍 ძიება'}
              </button>
            </div>

            {batchesLoading ? (
              <p style={{ textAlign: 'center', padding: '20px' }}>პარტიები იტვირთება...</p>
            ) : recentBatches.length === 0 ? (
              <p style={{ textAlign: 'center', color: '#666', padding: '20px' }}>პარტიები ვერ მოიძებნა.</p>
            ) : (
              recentBatches.map((batch) => (
                <div
                  key={batch.unique_id}
                  style={{
                    marginBottom: '20px', padding: '15px',
                    background: '#f8f9fa', borderRadius: '8px', border: '1px solid #dee2e6',
                  }}
                >
                  <div style={{ marginBottom: '15px' }}>
                    <h4 style={{ display: 'inline', marginRight: '15px' }}>
                      პარტია {batch.unique_id}
                    </h4>
                    <span className="badge badge-info">
                      {batch.packing_date} {batch.packing_time}
                    </span>
                    <span style={{ marginLeft: '10px' }}>
                      <strong>კომბინაციები:</strong> {batch.combo_list}
                    </span>
                  </div>

                  <div style={{ marginBottom: '10px' }}>
                    <strong>გამოყენებული შეყვანა პალეტები:</strong>
                  </div>

                  <div className="table-container">
                    <table>
                      <thead>
                        <tr>
                          <th>პალეტის შტრიხ.</th>
                          <th>ჯიში</th>
                          <th>ლოტი</th>
                          <th>მოკრეფის თარ.</th>
                          <th>კგ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batch.inputs.map((input, idx) => (
                          <tr key={idx}>
                            <td style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                              {input.pallet_barcode}
                            </td>
                            <td>{input.variety}</td>
                            <td>{input.lot_number}</td>
                            <td>{input.harvest_date}</td>
                            <td>{input.used_kg} კგ</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ marginTop: '20px', padding: '15px', background: '#f8f9fa', borderRadius: '8px', border: '2px solid #28a745' }}>
                    <div style={{ marginBottom: '15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '16px', color: '#155724' }}>📦 პარტიის გამოსავლის შტრიხკოდები:</strong>
                      <button
                        type="button"
                        className="btn btn-info"
                        style={{ fontSize: '13px', padding: '6px 15px' }}
                        onClick={() => handleTransferAllOutputs(batch.outputs)}
                        disabled={loading}
                      >
                        ❄️ ყველა გამოსავლის სამაცივრეში გადატანა
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '10px' }}>
                      {batch.outputs.map((output, i) => (
                        <div
                          key={i}
                          style={{
                            padding: '12px', background: 'white', borderRadius: '6px',
                            border: '1px solid #28a745', display: 'flex', flexDirection: 'column', gap: '8px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span className="badge badge-success" style={{ fontSize: '12px' }}>
                              {output.output_type}
                            </span>
                            <span style={{ fontSize: '12px', fontWeight: 'bold' }}>
                              {output.weight_kg} კგ
                            </span>
                          </div>

                          <div style={{
                            fontSize: '11px', fontFamily: 'monospace', fontWeight: 'bold',
                            padding: '6px', background: '#f8f9fa', borderRadius: '4px', wordBreak: 'break-all'
                          }}>
                            {output.barcode}
                          </div>

                          {output.unit_count && (
                            <div style={{ fontSize: '11px', color: '#666' }}>
                              ერთეულები: {output.unit_count} {output.unit_type}
                            </div>
                          )}

                          {output.status && output.status !== 'ready' && (
                            <div style={{ fontSize: '11px', padding: '6px', background: '#d1ecf1', borderRadius: '4px', color: '#0c5460', textAlign: 'center' }}>
                              ✅ სტატუსი: {output.status}
                              {output.current_location && (
                                <div style={{ fontSize: '10px', marginTop: '3px' }}>📍 {output.current_location}</div>
                              )}
                            </div>
                          )}

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {(!output.status || output.status === 'ready') ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  style={{ fontSize: '11px', padding: '5px 10px', width: '100%' }}
                                  onClick={() => handleTransferOutputToColdStorage(output.barcode)}
                                  disabled={loading}
                                >
                                  ❄️ სამაცივრეში გადატანა
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger"
                                  style={{ fontSize: '11px', padding: '5px 10px', width: '100%' }}
                                  onClick={() => handleDeleteOutput(output.barcode)}
                                  disabled={loading}
                                >
                                  🗑️ წაშლა
                                </button>
                              </>
                            ) : (
                              <div style={{ fontSize: '11px', padding: '5px 10px', background: '#d4edda', color: '#155724', textAlign: 'center', borderRadius: '4px' }}>
                                ✅ უკვე გადატანილია
                              </div>
                            )}
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: '11px', padding: '5px 10px', width: '100%' }}
                              onClick={() => handlePrintOutputLabel({ ...output, batch_unique_id: batch.unique_id })}
                              disabled={loading}
                            >
                              🖨️ ეტიკეტის ბეჭდვა
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {showRoomSelector && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div style={{
            background: 'white', padding: '30px', borderRadius: '8px',
            maxWidth: '500px', width: '90%', boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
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
                      padding: '15px 10px', fontSize: '16px',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px'
                    }}
                  >
                    <span style={{ fontSize: '20px' }}>❄️</span>
                    <span>ოთახი {room.room_number}</span>
                    {room.room_name && (
                      <small style={{ fontSize: '11px', opacity: 0.8 }}>{room.room_name}</small>
                    )}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => {
                setShowRoomSelector(false);
                setRoomSelectionCallback(null);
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

export default Packing;
