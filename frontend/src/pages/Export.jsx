import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../services/AuthContext';
import { exportAPI, receivingAPI, packingAPI, coldStorageAPI } from '../services/api';
import barcodeScanner, { normalizeBarcode } from '../utils/barcodeScanner';

const Export = () => {
  const { user } = useAuth();
  const [palletInputs, setPalletInputs] = useState([]);
  const [outputInputs, setOutputInputs] = useState([]);
  const [outputs, setOutputs] = useState([]);
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [createdBatch, setCreatedBatch] = useState(null);
  const [recentBatches, setRecentBatches] = useState([]);
  const [showBatches, setShowBatches] = useState(false);
  const [availableItems, setAvailableItems] = useState({ pallets: [], outputs: [] });
  const [showAvailableItems, setShowAvailableItems] = useState(false);
  const [removedBarcodes, setRemovedBarcodes] = useState(new Set());

  const availableItemsRef = useRef({ pallets: [], outputs: [] });
  const palletInputsRef = useRef([]);
  const outputInputsRef = useRef([]);

  useEffect(() => { availableItemsRef.current = availableItems; }, [availableItems]);
  useEffect(() => { palletInputsRef.current = palletInputs; }, [palletInputs]);
  useEffect(() => { outputInputsRef.current = outputInputs; }, [outputInputs]);

  const [batchData, setBatchData] = useState({
    export_date: new Date().toISOString().split('T')[0],
    export_time: new Date().toTimeString().slice(0, 5),
    responsible_employee: user?.internal_number || 1,
    destination: '',
    container_number: '',
    notes: '',
  });

  useEffect(() => {
    barcodeScanner.start();
    loadAvailableItems();

    const unsubscribe = barcodeScanner.onScan((barcode) => {
      setScannedBarcode(barcode);
      handleBarcodeScanned(barcode);
    });

    return () => {
      barcodeScanner.stop();
      unsubscribe();
    };
  }, []);

  const handleBarcodeScanned = async (barcode) => {
    if (!barcode) {
      setMessage({ type: 'error', text: 'არასწორი შტრიხკოდი' });
      return;
    }

    const normalizedBarcode = normalizeBarcode(barcode);

    if (normalizedBarcode.startsWith('P-') ||
        normalizedBarcode.startsWith('S-') ||
        normalizedBarcode.startsWith('SP-') ||
        normalizedBarcode.startsWith('W-')) {
      await lookupOutput(normalizedBarcode);
    } else {
      await lookupPallet(normalizedBarcode);
    }
  };

  const lookupPallet = async (barcode) => {
    if (palletInputsRef.current.some(p => p.barcode === barcode)) {
      setMessage({
        type: 'warning',
        text: `პალეტი ${barcode} უკვე არჩეულია`,
      });
      setScannedBarcode('');
      return;
    }

    if (availableItemsRef.current.pallets.some(p => p.barcode === barcode)) {
      setMessage({
        type: 'warning',
        text: `⚠️ გაფრთხილება: პალეტი ${barcode} უკვე ხელმისაწვდომ ნივთებშია!`,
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
          text: `პალეტს ${barcode} ხელმისაწვდომი წონა არ აქვს (${pallet.current_weight_kg || 0} კგ)`,
        });
        setScannedBarcode('');
        return;
      }

      if (pallet.status === 'in_cold_storage') {
        try {
          await coldStorageAPI.movePalletToExport(barcode);
          pallet.status = 'ready_for_export';
        } catch (moveError) {
          setMessage({
            type: 'error',
            text: moveError.response?.data?.error || `პალეტის ${barcode} ექსპორტში გადატანა ვერ მოხერხდა`,
          });
          setScannedBarcode('');
          return;
        }
      } else if (pallet.status !== 'ready_for_export') {
        setMessage({
          type: 'error',
          text: `პალეტი ${barcode} ექსპორტისთვის ხელმისაწვდომი არ არის (სტატუსი: ${pallet.status})`,
        });
        setScannedBarcode('');
        return;
      }

      setAvailableItems(prev => ({
        ...prev,
        pallets: [pallet, ...prev.pallets],
      }));

      setShowAvailableItems(true);

      setMessage({
        type: 'success',
        text: `✅ პალეტი ${barcode} დაემატა ხელმისაწვდომ ნივთებს: ${pallet.current_weight_kg} კგ (${pallet.variety})`,
      });
      setScannedBarcode('');
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'პალეტი ვერ მოიძებნა',
      });
      setScannedBarcode('');
    }
  };

  const lookupOutput = async (barcode) => {
    if (outputInputsRef.current.some(o => o.barcode === barcode)) {
      setMessage({
        type: 'warning',
        text: `გამოსავალი ${barcode} უკვე არჩეულია`,
      });
      setScannedBarcode('');
      return;
    }

    if (availableItemsRef.current.outputs.some(o => o.barcode === barcode)) {
      setMessage({
        type: 'warning',
        text: `⚠️ გაფრთხილება: გამოსავალი ${barcode} უკვე ხელმისაწვდომ ნივთებშია!`,
      });
      setScannedBarcode('');
      return;
    }

    try {
      const response = await packingAPI.getOutputByBarcode(barcode);
      const output = response.data;

      if (!output.weight_kg || output.weight_kg <= 0) {
        setMessage({
          type: 'error',
          text: `გამოსავალს ${barcode} წონა არ აქვს`,
        });
        setScannedBarcode('');
        return;
      }

      if (output.status === 'in_cold_storage') {
        try {
          await coldStorageAPI.moveOutputToExport(barcode);
          output.status = 'ready_for_export';
        } catch (moveError) {
          setMessage({
            type: 'error',
            text: moveError.response?.data?.error || `გამოსავლის ${barcode} ექსპორტში გადატანა ვერ მოხერხდა`,
          });
          setScannedBarcode('');
          return;
        }
      } else if (output.status !== 'ready_for_export') {
        setMessage({
          type: 'error',
          text: `გამოსავალი ${barcode} ექსპორტისთვის ხელმისაწვდომი არ არის (სტატუსი: ${output.status})`,
        });
        setScannedBarcode('');
        return;
      }

      setAvailableItems(prev => ({
        ...prev,
        outputs: [output, ...prev.outputs],
      }));

      setShowAvailableItems(true);

      setMessage({
        type: 'success',
        text: `✅ გამოსავალი ${barcode} დაემატა ხელმისაწვდომ ნივთებს: ${output.weight_kg} კგ (${output.output_type})`,
      });
      setScannedBarcode('');
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'გამოსავალი ვერ მოიძებნა',
      });
      setScannedBarcode('');
    }
  };

  const loadAvailableItems = async () => {
    try {
      const response = await exportAPI.getAvailableItems();
      const filteredPallets = response.data.pallets.filter(p => !removedBarcodes.has(p.barcode));
      const filteredOutputs = response.data.outputs.filter(o => !removedBarcodes.has(o.barcode));
      setAvailableItems({
        pallets: filteredPallets,
        outputs: filteredOutputs
      });
    } catch (error) {
      console.error('Error loading available items:', error);
      setMessage({
        type: 'error',
        text: 'ხელმისაწვდომი ნივთების ჩატვირთვა ვერ მოხერხდა',
      });
    }
  };

  const addPalletToSelected = (pallet) => {
    if (palletInputs.some(p => p.barcode === pallet.barcode)) {
      setMessage({ type: 'error', text: `პალეტი ${pallet.barcode} უკვე არჩეულია` });
      return;
    }

    setPalletInputs(prev => [
      ...prev,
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

    setMessage({ type: 'success', text: `პალეტი ${pallet.barcode} დაემატა შეყვანებს` });

    setAvailableItems(prev => ({
      ...prev,
      pallets: prev.pallets.filter(p => p.barcode !== pallet.barcode),
    }));
  };

  const addOutputToSelected = (output) => {
    if (outputInputs.some(o => o.barcode === output.barcode)) {
      setMessage({ type: 'error', text: `გამოსავალი ${output.barcode} უკვე არჩეულია` });
      return;
    }

    setOutputInputs(prev => [
      ...prev,
      {
        barcode: output.barcode,
        output_type: output.output_type,
        available_kg: output.weight_kg,
        used_kg: output.weight_kg,
        unit_count: output.unit_count,
        unit_type: output.unit_type,
      },
    ]);

    setMessage({ type: 'success', text: `გამოსავალი ${output.barcode} დაემატა შეყვანებს` });

    setAvailableItems(prev => ({
      ...prev,
      outputs: prev.outputs.filter(o => o.barcode !== output.barcode),
    }));
  };

  const updatePalletInputKg = (index, value) => {
    const newInputs = [...palletInputs];
    newInputs[index].used_kg = parseInt(value) || 0;
    setPalletInputs(newInputs);
  };

  const removePalletInput = (index) => {
    setPalletInputs(palletInputs.filter((_, i) => i !== index));
  };

  const updateOutputInputKg = (index, value) => {
    const newInputs = [...outputInputs];
    newInputs[index].used_kg = parseInt(value) || 0;
    setOutputInputs(newInputs);
  };

  const removeOutputInput = (index) => {
    setOutputInputs(outputInputs.filter((_, i) => i !== index));
  };

  const addOutput = () => {
    setOutputs([
      ...outputs,
      {
        output_type: 'CARTON',
        weight_kg: '',
        unit_count: '',
        unit_type: 'CARTON',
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
    const palletKg = palletInputs.reduce((sum, inp) => sum + (parseInt(inp.used_kg) || 0), 0);
    const outputKg = outputInputs.reduce((sum, out) => sum + (parseInt(out.used_kg) || 0), 0);
    return palletKg + outputKg;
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
        text: `წონების შეუსაბამობა: ${totalInput}კგ შეყვანა vs ${totalOutput}კგ გამოსავალი. სხვაობა: ${totalInput - totalOutput}კგ.`,
      });
      return;
    }

    if ((palletInputs.length === 0 && outputInputs.length === 0) || outputs.length === 0) {
      setMessage({
        type: 'error',
        text: 'დაამატეთ მინიმუმ ერთი შეყვანა (პალეტი ან გამოსავალი) და ერთი ექსპორტის გამოსავალი'
      });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const response = await exportAPI.createBatch({
        ...batchData,
        pallet_inputs: palletInputs.map((inp) => ({
          barcode: inp.barcode,
          used_kg: parseInt(inp.used_kg),
        })),
        output_inputs: outputInputs.map((out) => ({
          barcode: out.barcode,
          used_kg: parseInt(out.used_kg),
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
        text: `ექსპორტის პარტია ${response.data.batch.unique_id} წარმატებით შეიქმნა!`,
      });

      setCreatedBatch(response.data.batch);

      setPalletInputs([]);
      setOutputInputs([]);
      setOutputs([]);

      setBatchData({
        export_date: new Date().toISOString().split('T')[0],
        export_time: new Date().toTimeString().slice(0, 5),
        responsible_employee: user?.internal_number || 1,
        destination: '',
        container_number: '',
        notes: '',
      });

      if (showAvailableItems) {
        await loadAvailableItems();
      }

      await loadRecentBatches();

      setShowBatches(true);
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'ექსპორტის პარტიის შექმნა ვერ მოხერხდა',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadRecentBatches = async () => {
    setBatchesLoading(true);
    try {
      const today = new Date();
      const weekAgo = new Date(today);
      weekAgo.setDate(weekAgo.getDate() - 7);

      const response = await exportAPI.getBatches({
        start_date: weekAgo.toISOString().split('T')[0],
        end_date: today.toISOString().split('T')[0],
      });

      const sortedBatches = response.data.sort((a, b) => {
        const dateTimeA = new Date(`${a.export_date}T${a.export_time}`);
        const dateTimeB = new Date(`${b.export_date}T${b.export_time}`);
        return dateTimeB - dateTimeA;
      });

      const batchesWithDetails = await Promise.all(
        sortedBatches.slice(0, 5).map(async (batch) => {
          try {
            const details = await exportAPI.getBatch(batch.unique_id);
            return details.data;
          } catch (error) {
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

  const handlePrintOutputLabel = (output) => {
    const printWindow = window.open('', '', 'width=1000,height=600');

    const outputTypeLabels = {
      'CARTON': 'კარტონი',
      'PALLET': 'პალეტი',
      'CONTAINER': 'კონტეინერი'
    };

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>ექსპორტის ეტიკეტი - ${output.barcode}</title>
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
          <div class="label-title">ექსპორტის ეტიკეტი</div>
          <div class="output-type">${outputTypeLabels[output.output_type] || output.output_type}</div>
          <svg id="barcode"></svg>
          <div class="label-info"><strong>შტრიხკოდი:</strong> ${output.barcode}</div>
          <div class="label-info"><strong>წონა:</strong> ${output.weight_kg} კგ</div>
          <div class="label-info"><strong>ერთეულები:</strong> ${output.units || 'N/A'}</div>
          <div class="label-info"><strong>პარტია:</strong> #${output.batch_id}</div>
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

  const handleDeleteOutput = async (outputBarcode) => {
    if (!confirm(`დარწმუნებული ხართ, რომ გსურთ ექსპორტის გამოსავლის ${outputBarcode} წაშლა?\n\nეს მოქმედება შეუქცევადია.`)) {
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      await exportAPI.deleteOutput(outputBarcode);

      setMessage({
        type: 'success',
        text: `ექსპორტის გამოსავალი ${outputBarcode} წაშლილია`,
      });

      await loadRecentBatches();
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

  const removePalletFromAvailable = async (barcode) => {
    try {
      setLoading(true);
      await exportAPI.returnToColdStorage(barcode, 'pallet');

      setAvailableItems(prev => ({
        ...prev,
        pallets: prev.pallets.filter(p => p.barcode !== barcode),
      }));
      setRemovedBarcodes(prev => new Set([...prev, barcode]));
      setMessage({
        type: 'success',
        text: `პალეტი ${barcode} დაბრუნდა სამაცივრეში`,
      });
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `პალეტის ${barcode} სამაცივრეში დაბრუნება ვერ მოხერხდა`,
      });
    } finally {
      setLoading(false);
    }
  };

  const removeOutputFromAvailable = async (barcode) => {
    try {
      setLoading(true);
      await exportAPI.returnToColdStorage(barcode, 'output');

      setAvailableItems(prev => ({
        ...prev,
        outputs: prev.outputs.filter(o => o.barcode !== barcode),
      }));
      setRemovedBarcodes(prev => new Set([...prev, barcode]));
      setMessage({
        type: 'success',
        text: `გამოსავალი ${barcode} დაბრუნდა სამაცივრეში`,
      });
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || `გამოსავლის ${barcode} სამაცივრეში დაბრუნება ვერ მოხერხდა`,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h2>ექსპორტის მოდული</h2>
        <p>ექსპორტის პარტიების შექმნა პალეტებით და შეფუთვის გამოსავლებით</p>
      </div>

      <div className="alert alert-info">
        პალეტის ან შეფუთვის გამოსავლის შტრიხკოდების სკანირება შეყვანებად დასამატებლად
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
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 2000, padding: '20px', overflowY: 'auto'
        }}>
          <div style={{
            background: 'white', borderRadius: '12px', padding: '30px',
            maxWidth: '1200px', width: '100%', maxHeight: '90vh', overflowY: 'auto',
            position: 'relative', boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: '20px', borderBottom: '2px solid #28a745', paddingBottom: '15px'
            }}>
              <h3 style={{ margin: 0, color: '#28a745' }}>
                ✅ ექსპორტის პარტია {createdBatch.unique_id} შეიქმნა
              </h3>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => setCreatedBatch(null)}
                style={{ fontSize: '16px', padding: '10px 25px', fontWeight: 'bold' }}
              >
                დახურვა და ექსპორტზე დაბრუნება
              </button>
            </div>

            <div style={{ marginTop: '20px' }}>
              <h4>ექსპორტის გამოსავლის შტრიხკოდები</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '15px' }}>
                {createdBatch.outputs && createdBatch.outputs.map((output, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '15px', background: '#f8f9fa',
                      borderRadius: '8px', border: '2px solid #28a745'
                    }}
                  >
                    <div style={{ marginBottom: '10px' }}>
                      <span className="badge badge-success">{output.output_type}</span>
                      <span style={{ marginLeft: '10px', fontWeight: 'bold' }}>{output.weight_kg} კგ</span>
                    </div>
                    <div style={{
                      fontFamily: 'monospace', fontSize: '14px',
                      padding: '8px', background: 'white', borderRadius: '4px', marginBottom: '10px'
                    }}>
                      {output.barcode}
                    </div>
                    {output.unit_count && (
                      <div style={{ fontSize: '12px', color: '#666' }}>
                        ერთეულები: {output.unit_count} {output.unit_type}
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: '12px', padding: '5px 10px', marginTop: '10px', width: '100%' }}
                      onClick={() => handlePrintOutputLabel(output)}
                    >
                      🖨️ ეტიკეტის ბეჭდვა
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div style={{
              marginTop: '25px', padding: '15px', background: '#f8f9fa',
              borderRadius: '8px', textAlign: 'center'
            }}>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => setCreatedBatch(null)}
                style={{ fontSize: '16px', padding: '12px 30px', fontWeight: 'bold' }}
              >
                დასრულება — ექსპორტის ეკრანზე დაბრუნება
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
              <label>ექსპორტის თარიღი</label>
              <input
                type="date"
                value={batchData.export_date}
                onChange={(e) => setBatchData({ ...batchData, export_date: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>ექსპორტის დრო</label>
              <input
                type="time"
                value={batchData.export_time}
                onChange={(e) => setBatchData({ ...batchData, export_time: e.target.value })}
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
          <div className="form-row">
            <div className="form-group">
              <label>დანიშნულება</label>
              <input
                type="text"
                value={batchData.destination}
                onChange={(e) => setBatchData({ ...batchData, destination: e.target.value })}
                placeholder="მაგ. როტერდამის პორტი, ნიდერლანდები"
              />
            </div>
            <div className="form-group">
              <label>კონტეინერის ნომერი</label>
              <input
                type="text"
                value={batchData.container_number}
                onChange={(e) => setBatchData({ ...batchData, container_number: e.target.value })}
                placeholder="მაგ. ABCD1234567"
              />
            </div>
          </div>
          <div className="form-group">
            <label>შენიშვნები (არასავალდებულო)</label>
            <textarea
              value={batchData.notes}
              onChange={(e) => setBatchData({ ...batchData, notes: e.target.value })}
              placeholder="დამატებითი შენიშვნები..."
              rows="3"
            />
          </div>
        </div>

        <div className="card">
          <div className="card-header">შტრიხკოდის სკანირება</div>
          <div className="form-group">
            <label>შტრიხკოდის სკანირება ან შეყვანა (პალეტი ან შეფუთვის გამოსავალი)</label>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                className="scanner-input"
                value={scannedBarcode}
                onChange={(e) => setScannedBarcode(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleBarcodeScanned(scannedBarcode);
                  }
                }}
                placeholder="დაასკანირეთ ან ხელით შეიყვანეთ..."
                data-scanner-input="true"
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleBarcodeScanned(scannedBarcode)}
                disabled={!scannedBarcode || loading}
              >
                შტრიხკოდის ძიება
              </button>
            </div>
            <small>სკანერით ან ხელით შეყვანა</small>
          </div>
        </div>

        <div className="card" style={{ marginTop: '20px', marginBottom: '20px' }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>ექსპორტისთვის ხელმისაწვდომი ნივთები</span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowAvailableItems(!showAvailableItems)}
              style={{ fontSize: '14px', padding: '6px 15px' }}
            >
              {showAvailableItems ? 'დამალვა' : 'ჩვენება'}
            </button>
          </div>

          {showAvailableItems && (
            <div style={{ padding: '15px' }}>
              <div style={{ marginBottom: '30px' }}>
                <h4 style={{ marginBottom: '15px', color: '#333' }}>
                  ხელმისაწვდომი პალეტები ({availableItems.pallets.length})
                </h4>

                {availableItems.pallets.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px' }}>
                    <p style={{ color: '#666' }}>ექსპორტისთვის პალეტები ხელმისაწვდომი არ არის</p>
                  </div>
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
                          <th>წონა</th>
                          <th>მოქმედებები</th>
                        </tr>
                      </thead>
                      <tbody>
                        {availableItems.pallets.map((pallet) => (
                          <tr key={pallet.id}>
                            <td style={{ fontFamily: 'monospace', fontWeight: 'bold', fontSize: '13px' }}>
                              {pallet.barcode}
                            </td>
                            <td>{pallet.combination_code}</td>
                            <td>{pallet.variety}</td>
                            <td>{pallet.lot_number}</td>
                            <td>{pallet.harvest_date}</td>
                            <td>
                              <span style={{ fontWeight: 'bold', color: '#28a745' }}>
                                {pallet.current_weight_kg} კგ
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-success"
                                  onClick={() => addPalletToSelected(pallet)}
                                  disabled={palletInputs.some(p => p.barcode === pallet.barcode)}
                                  style={{ fontSize: '12px', padding: '5px 12px' }}
                                >
                                  {palletInputs.some(p => p.barcode === pallet.barcode) ? 'დამატებულია' : 'ექსპორტში'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger"
                                  onClick={() => removePalletFromAvailable(pallet.barcode)}
                                  disabled={loading}
                                  style={{ fontSize: '12px', padding: '5px 12px' }}
                                >
                                  ამოღება
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h4 style={{ marginBottom: '15px', color: '#333' }}>
                  ხელმისაწვდომი გამოსავლები ({availableItems.outputs.length})
                </h4>

                {availableItems.outputs.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px' }}>
                    <p style={{ color: '#666' }}>ექსპორტისთვის გამოსავლები ხელმისაწვდომი არ არის</p>
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>შტრიხკოდი</th>
                          <th>ტიპი</th>
                          <th>წონა</th>
                          <th>ერთეულები</th>
                          <th>პარტიის ID</th>
                          <th>მოქმედებები</th>
                        </tr>
                      </thead>
                      <tbody>
                        {availableItems.outputs.map((output) => (
                          <tr key={output.id}>
                            <td style={{ fontFamily: 'monospace', fontWeight: 'bold', fontSize: '13px' }}>
                              {output.barcode}
                            </td>
                            <td>
                              <span className="badge badge-info">{output.output_type}</span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 'bold', color: '#28a745' }}>
                                {output.weight_kg} კგ
                              </span>
                            </td>
                            <td>
                              {output.unit_count ? `${output.unit_count} ${output.unit_type}` : 'N/A'}
                            </td>
                            <td>#{output.batch_id}</td>
                            <td>
                              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-success"
                                  onClick={() => addOutputToSelected(output)}
                                  disabled={outputInputs.some(o => o.barcode === output.barcode)}
                                  style={{ fontSize: '12px', padding: '5px 12px' }}
                                >
                                  {outputInputs.some(o => o.barcode === output.barcode) ? 'დამატებულია' : 'ექსპორტში'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger"
                                  onClick={() => removeOutputFromAvailable(output.barcode)}
                                  disabled={loading}
                                  style={{ fontSize: '12px', padding: '5px 12px' }}
                                >
                                  ამოღება
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header flex-between">
            <span>არჩეული პალეტები ({palletInputs.length}) — სულ: {palletInputs.reduce((sum, p) => sum + (parseInt(p.used_kg) || 0), 0)} კგ</span>
          </div>

          {palletInputs.length > 0 && (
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
                  {palletInputs.map((inp, idx) => (
                    <tr key={idx}>
                      <td style={{ fontSize: '12px' }}>{inp.barcode}</td>
                      <td>{inp.combination_code}</td>
                      <td>{inp.variety}</td>
                      <td>{inp.available_kg}</td>
                      <td>
                        <input
                          type="number"
                          value={inp.used_kg}
                          onChange={(e) => updatePalletInputKg(idx, e.target.value)}
                          style={{ width: '80px' }}
                          max={inp.available_kg}
                          required
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ fontSize: '12px', padding: '5px 10px' }}
                          onClick={() => removePalletInput(idx)}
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
            <span>არჩეული გამოსავლები ({outputInputs.length}) — სულ: {outputInputs.reduce((sum, o) => sum + (parseInt(o.used_kg) || 0), 0)} კგ</span>
          </div>

          {outputInputs.length > 0 && (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>შტრიხკოდი</th>
                    <th>ტიპი</th>
                    <th>ერთეულები</th>
                    <th>ხელმისაწვდომი კგ</th>
                    <th>გამოყენებული კგ</th>
                    <th>მოქმედებები</th>
                  </tr>
                </thead>
                <tbody>
                  {outputInputs.map((out, idx) => (
                    <tr key={idx}>
                      <td style={{ fontSize: '12px', fontFamily: 'monospace' }}>{out.barcode}</td>
                      <td>
                        <span className="badge badge-info">{out.output_type}</span>
                      </td>
                      <td>
                        {out.unit_count ? `${out.unit_count} ${out.unit_type}` : 'N/A'}
                      </td>
                      <td>{out.available_kg} კგ</td>
                      <td>
                        <input
                          type="number"
                          value={out.used_kg}
                          onChange={(e) => updateOutputInputKg(idx, e.target.value)}
                          style={{ width: '80px' }}
                          max={out.available_kg}
                          required
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ fontSize: '12px', padding: '5px 10px' }}
                          onClick={() => removeOutputInput(idx)}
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
            <span>ექსპორტის გამოსავლები ({outputs.length}) — სულ: {getTotalOutputKg()} კგ</span>
            <button type="button" className="btn btn-primary" onClick={addOutput}>
              + ექსპორტის გამოსავლის დამატება
            </button>
          </div>

          {(palletInputs.length > 0 || outputInputs.length > 0) && (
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
                    {getTotalInputKg() - getTotalOutputKg() === 0 ? '✅ დაბალანსებულია — მზადაა გასაგზავნად' :
                     getTotalInputKg() - getTotalOutputKg() > 0 ? 'დაამატეთ გამოსავლები დასაბალანსებლად' :
                     'გამოსავალი აჭარბებს შეყვანას — შეამოწმეთ წონები'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {outputs.map((out, idx) => (
            <div key={idx} style={{ padding: '15px', background: '#f8f9fa', marginBottom: '10px', borderRadius: '5px' }}>
              <div className="form-row">
                <div className="form-group">
                  <label>გამოსავლის ტიპი</label>
                  <select
                    value={out.output_type}
                    onChange={(e) => updateOutput(idx, 'output_type', e.target.value)}
                    required
                  >
                    <option value="CARTON">კარტონი</option>
                    <option value="PALLET">პალეტი</option>
                    <option value="CONTAINER">კონტეინერი</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>წონა (კგ)</label>
                  <input
                    type="number"
                    value={out.weight_kg}
                    onChange={(e) => updateOutput(idx, 'weight_kg', e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>ერთეულების რაოდ.</label>
                  <input
                    type="number"
                    value={out.unit_count}
                    onChange={(e) => updateOutput(idx, 'unit_count', e.target.value)}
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
                    <option value="CARTON">კარტონი</option>
                    <option value="BOX">ყუთი</option>
                    <option value="PALLET">პალეტი</option>
                  </select>
                </div>
                <div className="form-group" style={{ display: 'flex', alignItems: 'end' }}>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => removeOutput(idx)}
                    style={{ fontSize: '14px', padding: '8px 15px' }}
                  >
                    გამოსავლის ამოღება
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <button type="submit" className="btn btn-success" disabled={loading}>
          {loading ? 'იქმნება...' : '✅ ექსპორტის პარტიის შექმნა'}
        </button>
      </form>

      <div className="card" style={{ marginTop: '30px' }}>
        <div className="card-header flex-between">
          <span>ბოლო 7 დღის ექსპორტის პარტიები</span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              const next = !showBatches;
              setShowBatches(next);
              if (next) {
                loadRecentBatches();
              }
            }}
          >
            {showBatches ? 'დამალვა' : 'ჩვენება'}
          </button>
        </div>

        {showBatches && (
          <div style={{ padding: '15px' }}>
            {batchesLoading ? (
              <p>პარტიები იტვირთება...</p>
            ) : recentBatches.length === 0 ? (
              <p>ბოლო 7 დღის განმავლობაში ექსპორტის პარტიები ვერ მოიძებნა.</p>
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
                      ექსპორტის პარტია {batch.unique_id}
                    </h4>
                    <span className="badge badge-info">
                      {batch.export_date} {batch.export_time}
                    </span>
                    <div style={{ marginTop: '10px' }}>
                      <strong>დანიშნულება:</strong> {batch.destination}
                      <span style={{ marginLeft: '20px' }}>
                        <strong>კონტეინერი:</strong> {batch.container_number}
                      </span>
                    </div>
                    {batch.notes && (
                      <div style={{ marginTop: '5px', fontSize: '14px', color: '#666' }}>
                        <strong>შენიშვნები:</strong> {batch.notes}
                      </div>
                    )}
                  </div>

                  {batch.pallet_inputs && batch.pallet_inputs.length > 0 && (
                    <>
                      <div style={{ marginBottom: '10px', marginTop: '20px' }}>
                        <strong>გამოყენებული პალეტები:</strong>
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
                            {batch.pallet_inputs.map((input, idx) => (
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
                    </>
                  )}

                  {batch.output_inputs && batch.output_inputs.length > 0 && (
                    <>
                      <div style={{ marginBottom: '10px', marginTop: '20px' }}>
                        <strong>გამოყენებული გამოსავლები:</strong>
                      </div>

                      <div className="table-container">
                        <table>
                          <thead>
                            <tr>
                              <th>გამოსავლის შტრიხ.</th>
                              <th>ტიპი</th>
                              <th>წონა კგ</th>
                              <th>ერთეულები</th>
                            </tr>
                          </thead>
                          <tbody>
                            {batch.output_inputs.map((input, idx) => (
                              <tr key={idx}>
                                <td style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                                  {input.output_barcode}
                                </td>
                                <td>
                                  <span className="badge badge-info">{input.output_type}</span>
                                </td>
                                <td>{input.weight_kg} კგ</td>
                                <td>
                                  {input.unit_count ? `${input.unit_count} ${input.unit_type}` : 'N/A'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  <div style={{ marginTop: '20px', padding: '15px', background: '#f8f9fa', borderRadius: '8px', border: '2px solid #28a745' }}>
                    <div style={{ marginBottom: '15px' }}>
                      <strong style={{ fontSize: '16px', color: '#155724' }}>ექსპორტის გამოსავლის შტრიხკოდები:</strong>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '10px' }}>
                      {batch.outputs && batch.outputs.map((output, i) => (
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

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: '11px', padding: '5px 10px', width: '100%' }}
                              onClick={() => handlePrintOutputLabel(output)}
                              disabled={loading}
                            >
                              🖨️ ეტიკეტის ბეჭდვა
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
    </div>
  );
};

export default Export;
