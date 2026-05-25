import React, { useState } from 'react';
import { reportsAPI } from '../services/api';
import * as XLSX from 'xlsx';

const Reports = () => {
  const [reportType, setReportType] = useState('pallet-receiving');
  const [data, setData] = useState([]);
  const [traceabilityData, setTraceabilityData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    start_date: '', end_date: '', combination_code: '', lot_number: '',
    variety: '', room_number: '', output_type: '', date_filter: 'receiving',
  });

  const handleFilterChange = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });

  const loadReport = async () => {
    setLoading(true); setData([]); setTraceabilityData(null); setError('');
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([_, v]) => v !== ''));
      let response;
      switch (reportType) {
        case 'pallet-receiving': response = await reportsAPI.getPalletReceivingReport(params); setData(response.data); break;
        case 'cold-storage': response = await reportsAPI.getColdStorageInventoryReport(params); setData(response.data); break;
        case 'packing-batches': response = await reportsAPI.getPackingBatchesReport(params); setData(response.data); break;
        case 'output-traceability': response = await reportsAPI.getOutputTraceabilityReport(params); setData(response.data); break;
        case 'waste': response = await reportsAPI.getWasteReport(params); setData(response.data); break;
        case 'traceability': response = await reportsAPI.getTraceabilityReport(params); setTraceabilityData(response.data); break;
      }
    } catch (err) {
      setError('ანგარიშის ჩატვირთვა ვერ მოხერხდა. სცადეთ თავიდან.');
    } finally {
      setLoading(false);
    }
  };

  const downloadTraceabilityExcel = () => {
    if (!traceabilityData) return;
    const wb = XLSX.utils.book_new();
    const detailHeaders = ['მიღების შტრიხკოდი','მიღების თარიღი','ჯიში','ლოტის ნომ.','მიღ. კგ','შეფ. თარ.','შეფ. პარ. ID','შეფ. კგ','შეფ. გამ. შტრ.','შეფ. გამ. ტიპი','შეფ. გამ. კგ','ექსპ. თარ.','ექსპ. პარ. ID','ექსპ. გამ. შტრ.','ექსპ. კგ'];
    const detailKeys = ['receiving_barcode','receiving_date','variety','lot_number','received_kg','packing_date','packing_batch_id','packing_kg_used','packing_output_barcode','packing_output_type','packing_output_kg','export_date','export_batch_id','export_output_barcode','export_kg'];
    const ws1 = XLSX.utils.aoa_to_sheet([detailHeaders, ...traceabilityData.detail.map(r => detailKeys.map(k => r[k] ?? ''))]);
    ws1['!cols'] = [22,14,14,10,12,14,16,16,28,18,16,14,16,28,10].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws1, 'დეტალები');
    const summaryHeaders = ['მიღების შტრიხკოდი','მიღების თარიღი','ჯიში','ლოტი','მიღ. კგ','შეფ. კგ','დარჩ. კგ','ექსპ. კგ','საცავში კგ','შემოწმება'];
    const summaryKeys = ['receiving_barcode','receiving_date','variety','lot_number','received_kg','packed_kg','remaining_unpacked_kg','exported_kg','in_storage_kg','check'];
    const ws2 = XLSX.utils.aoa_to_sheet([summaryHeaders, ...traceabilityData.summary.map(r => summaryKeys.map(k => r[k] ?? ''))]);
    ws2['!cols'] = [22,14,14,10,12,10,22,12,14,10].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws2, 'შეჯამება');
    XLSX.writeFile(wb, `traceability_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const downloadCSV = () => {
    const params = Object.fromEntries(Object.entries(filters).filter(([_, v]) => v !== ''));
    reportsAPI.downloadCSV(`/reports/${reportType}`, params);
  };

  return (
    <div>
      <div className="page-header">
        <h2>ანგარიშები და ექსპორტი</h2>
        <p>გამჭვირვალობის ანგარიშების გენერაცია და მონაცემთა ექსპორტი</p>
      </div>

      <div className="card">
        <div className="card-header">ანგარიშის ტიპის არჩევა</div>
        <div className="form-group">
          <label>ანგარიშის ტიპი</label>
          <select value={reportType} onChange={(e) => {
            setReportType(e.target.value);
            setFilters({ start_date: '', end_date: '', combination_code: '', lot_number: '', variety: '', room_number: '', output_type: '', date_filter: 'receiving' });
            setData([]); setTraceabilityData(null); setError('');
          }}>
            <option value="pallet-receiving">პალეტების მიღების ანგარიში</option>
            <option value="cold-storage">სამაცივრო მარაგი</option>
            <option value="packing-batches">შეფუთვის პარტიების ანგარიში</option>
            <option value="output-traceability">გამოსავლის თვალთვალი</option>
            <option value="waste">ნარჩენების ანგარიში</option>
            <option value="traceability">სრული ჯაჭვის თვალთვალი</option>
          </select>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>დაწყების თარიღი</label>
            <input type="date" name="start_date" value={filters.start_date} onChange={handleFilterChange} />
          </div>
          <div className="form-group">
            <label>დასრულების თარიღი</label>
            <input type="date" name="end_date" value={filters.end_date} onChange={handleFilterChange} />
          </div>
          {reportType === 'pallet-receiving' && (
            <>
              <div className="form-group">
                <label>კომბინაციის კოდი</label>
                <input type="text" name="combination_code" value={filters.combination_code} onChange={handleFilterChange} placeholder="მაგ. O7" />
              </div>
              <div className="form-group">
                <label>ლოტის ნომერი</label>
                <input type="number" name="lot_number" value={filters.lot_number} onChange={handleFilterChange} />
              </div>
            </>
          )}
          {reportType === 'cold-storage' && (
            <div className="form-group">
              <label>ოთახის ნომერი</label>
              <input type="text" name="room_number" value={filters.room_number} onChange={handleFilterChange} />
            </div>
          )}
          {reportType === 'traceability' && (
            <div className="form-group">
              <label>გაფილტვრა თარიღით</label>
              <select name="date_filter" value={filters.date_filter} onChange={handleFilterChange}>
                <option value="receiving">მიღების თარიღი</option>
                <option value="packing">შეფუთვის თარიღი</option>
                <option value="export">ექსპორტის თარიღი</option>
              </select>
            </div>
          )}
          {reportType === 'output-traceability' && (
            <div className="form-group">
              <label>გამოსავლის ტიპი</label>
              <select name="output_type" value={filters.output_type} onChange={handleFilterChange}>
                <option value="">ყველა</option>
                <option value="P">P - შეფუთული</option>
                <option value="S">S - დახარისხებული</option>
                <option value="SP">SP - დახ. და შეფ.</option>
                <option value="W">W - ნარჩენი</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-gap">
          <button className="btn btn-primary" onClick={loadReport} disabled={loading}>📊 ანგარიშის გენერაცია</button>
          {reportType === 'traceability' ? (
            <button className="btn btn-success" onClick={downloadTraceabilityExcel} disabled={!traceabilityData}>📥 Excel-ის ჩამოტვირთვა</button>
          ) : (
            <button className="btn btn-success" onClick={downloadCSV} disabled={data.length === 0}>📥 CSV-ის ჩამოტვირთვა</button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: '15px' }}>{error}</div>}
      {loading && <div className="loading"><div className="spinner"></div><p>იტვირთება...</p></div>}

      {data.length > 0 && (
        <div className="card">
          <div className="card-header">შედეგები ({data.length} ჩანაწერი)</div>
          <div className="table-container">
            <table>
              <thead>
                <tr>{Object.keys(data[0]).map((key) => <th key={key}>{key.replace(/_/g, ' ').toUpperCase()}</th>)}</tr>
              </thead>
              <tbody>
                {data.map((row, idx) => (
                  <tr key={idx}>{Object.keys(row).map((key) => <td key={key}>{row[key]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {traceabilityData && (
        <div>
          <div className="card">
            <div className="card-header">სრული თვალთვალი — დეტალები ({traceabilityData.detail.length} სტრიქონი, პირველი 50)</div>
            <div className="table-container" style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>მიღ. შტრ.</th><th>მიღ. თარ.</th><th>ჯიში</th><th>ლოტი</th><th>მიღ. კგ</th>
                    <th>შეფ. თარ.</th><th>შეფ. პარ.</th><th>შეფ. კგ</th><th>შეფ. გამ. შტრ.</th>
                    <th>ტიპი</th><th>შეფ. გამ. კგ</th><th>ექსპ. თარ.</th><th>ექსპ. პარ.</th>
                    <th>ექსპ. გამ. შტრ.</th><th>ექსპ. კგ</th>
                  </tr>
                </thead>
                <tbody>
                  {traceabilityData.detail.slice(0, 50).map((row, idx) => (
                    <tr key={idx}>
                      <td style={{ fontFamily: 'monospace', fontSize: '11px' }}>{row.receiving_barcode}</td>
                      <td>{row.receiving_date}</td><td>{row.variety}</td><td>{row.lot_number}</td><td>{row.received_kg}</td>
                      <td>{row.packing_date}</td><td>{row.packing_batch_id}</td><td>{row.packing_kg_used}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '11px' }}>{row.packing_output_barcode}</td>
                      <td>{row.packing_output_type}</td><td>{row.packing_output_kg}</td>
                      <td>{row.export_date}</td><td>{row.export_batch_id}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '11px' }}>{row.export_output_barcode}</td>
                      <td>{row.export_kg}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card" style={{ marginTop: '20px' }}>
            <div className="card-header">სრული თვალთვალი — შეჯამება ({traceabilityData.summary.length} პალეტი)</div>
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>მიღ. შტრ.</th><th>მიღ. თარ.</th><th>ჯიში</th><th>ლოტი</th>
                    <th>მიღ. კგ</th><th>შეფ. კგ</th><th>დარჩ. კგ</th><th>ექსპ. კგ</th><th>საცავში კგ</th><th>შემოწმება</th>
                  </tr>
                </thead>
                <tbody>
                  {traceabilityData.summary.map((row, idx) => (
                    <tr key={idx} style={{ background: row.check !== 'OK' ? '#fff3cd' : 'inherit' }}>
                      <td style={{ fontFamily: 'monospace', fontSize: '11px' }}>{row.receiving_barcode}</td>
                      <td>{row.receiving_date}</td><td>{row.variety}</td><td>{row.lot_number}</td>
                      <td><strong>{row.received_kg}</strong></td><td>{row.packed_kg}</td>
                      <td>{row.remaining_unpacked_kg}</td><td>{row.exported_kg}</td><td>{row.in_storage_kg}</td>
                      <td><span style={{ color: row.check === 'OK' ? '#28a745' : '#dc3545', fontWeight: 'bold' }}>{row.check}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Reports;
