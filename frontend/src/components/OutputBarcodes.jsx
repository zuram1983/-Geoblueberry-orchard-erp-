import React from 'react';
import { PrintableBarcode } from './BarcodeDisplay';

/**
 * OutputBarcodes Component
 * Displays multiple output barcodes from a packing batch
 */
const OutputBarcodes = ({ outputs, batchId, packingDate }) => {
  if (!outputs || outputs.length === 0) {
    return null;
  }

  const getOutputTypeName = (type) => {
    const types = {
      'P': 'Packed',
      'S': 'Sorted',
      'SP': 'Sorted & Packed',
      'W': 'Waste'
    };
    return types[type] || type;
  };

  const printAllLabels = () => {
    outputs.forEach((output, index) => {
      setTimeout(() => {
        printSingleLabel(output);
      }, index * 500); // Delay between each print
    });
  };

  const printSingleLabel = (output) => {
    const printWindow = window.open('', '', 'width=800,height=600');
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = `
      <div class="label-container">
        <div class="label-title">Output Barcode Label - ${getOutputTypeName(output.output_type)}</div>
        <div class="barcode-section">
          <svg id="barcode-${output.barcode}"></svg>
        </div>
        <table class="info-table">
          <tbody>
            <tr>
              <td>Output Type</td>
              <td>${getOutputTypeName(output.output_type)}</td>
            </tr>
            <tr>
              <td>Batch ID</td>
              <td>${batchId}</td>
            </tr>
            <tr>
              <td>Packing Date</td>
              <td>${packingDate}</td>
            </tr>
            <tr>
              <td>Weight</td>
              <td>${output.weight_kg} kg</td>
            </tr>
            ${output.unit_count ? `
            <tr>
              <td>Units</td>
              <td>${output.unit_count} ${output.unit_type}</td>
            </tr>
            ` : ''}
          </tbody>
        </table>
      </div>
    `;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Output Label - ${output.barcode}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 20px;
              margin: 0;
            }
            .label-container {
              border: 3px solid #000;
              padding: 20px;
              max-width: 600px;
              margin: 0 auto;
            }
            .label-title {
              text-align: center;
              font-size: 24px;
              font-weight: bold;
              margin-bottom: 20px;
              border-bottom: 2px solid #000;
              padding-bottom: 10px;
            }
            .barcode-section {
              text-align: center;
              margin: 20px 0;
              padding: 15px;
              background: #fff;
            }
            .info-table {
              width: 100%;
              margin-top: 20px;
              border-collapse: collapse;
            }
            .info-table td {
              padding: 8px;
              border: 1px solid #000;
              font-size: 14px;
            }
            .info-table td:first-child {
              font-weight: bold;
              width: 40%;
              background: #f0f0f0;
            }
            @media print {
              body { padding: 0; }
            }
          </style>
          <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"></script>
        </head>
        <body>
          ${tempDiv.innerHTML}
          <script>
            JsBarcode("#barcode-${output.barcode}", "${output.barcode}", {
              format: "CODE128",
              width: 3,
              height: 100,
              displayValue: true,
              fontSize: 16,
              margin: 10
            });
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 100);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="card" style={{ background: '#d4edda', borderColor: '#c3e6cb', marginTop: '20px' }}>
      <div className="card-header" style={{ color: '#155724' }}>
        ✅ Output Barcodes Generated ({outputs.length} labels)
      </div>

      <div style={{ padding: '15px' }}>
        {/* Batch Information */}
        <div style={{
          marginBottom: '25px',
          padding: '20px',
          background: 'white',
          borderRadius: '8px',
          border: '2px solid #28a745',
          textAlign: 'center'
        }}>
          <h3 style={{
            fontSize: '18px',
            color: '#155724',
            marginBottom: '10px',
            fontWeight: 'bold'
          }}>
            📋 Packing Batch Identifier
          </h3>
          <div style={{
            fontSize: '32px',
            fontWeight: 'bold',
            fontFamily: 'monospace',
            color: '#28a745',
            padding: '10px',
            background: '#f8f9fa',
            borderRadius: '5px',
            marginBottom: '10px'
          }}>
            {batchId}
          </div>
          <p style={{ fontSize: '14px', color: '#666', marginBottom: '5px' }}>
            <strong>Packing Date:</strong> {packingDate}
          </p>
          <p style={{ fontSize: '12px', color: '#666', fontStyle: 'italic' }}>
            ℹ️ This Batch ID is embedded in all output barcodes below
          </p>
        </div>

        {/* Quick Print Buttons */}
        <div style={{ marginBottom: '30px', padding: '15px', background: '#f8f9fa', borderRadius: '8px', border: '1px solid #c3e6cb' }}>
          <h4 style={{ marginBottom: '15px', fontSize: '16px', color: '#155724' }}>Quick Print Individual Labels:</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            {outputs.map((output, index) => (
              <button
                key={index}
                className="btn btn-primary"
                onClick={() => printSingleLabel(output)}
                style={{
                  fontSize: '14px',
                  padding: '10px 15px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span>🖨️ {getOutputTypeName(output.output_type)}</span>
                <span style={{ fontSize: '12px', opacity: 0.8 }}>{output.weight_kg}kg</span>
              </button>
            ))}
          </div>
        </div>

        {outputs.map((output, index) => (
          <div key={index} style={{ marginBottom: '30px', padding: '20px', background: 'white', borderRadius: '8px', border: '2px solid #28a745' }}>
            <div style={{ marginBottom: '15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span className="badge badge-success" style={{ fontSize: '14px', padding: '8px 15px', marginRight: '10px' }}>
                  {getOutputTypeName(output.output_type)}
                </span>
                <strong>Weight:</strong> {output.weight_kg} kg
                {output.unit_count && (
                  <span> | <strong>Units:</strong> {output.unit_count} {output.unit_type}</span>
                )}
              </div>
              <button
                className="btn btn-primary"
                onClick={() => printSingleLabel(output)}
                style={{ fontSize: '14px', padding: '8px 20px' }}
              >
                🖨️ Print This Label
              </button>
            </div>

            <PrintableBarcode
              barcode={output.barcode}
              combination={`Batch ${batchId}`}
              variety={getOutputTypeName(output.output_type)}
              date={packingDate}
              weight={output.weight_kg}
              title={`Output Label - ${getOutputTypeName(output.output_type)}`}
            />
          </div>
        ))}

        <div style={{ textAlign: 'center', marginTop: '20px', paddingTop: '20px', borderTop: '2px solid #c3e6cb' }}>
          <button className="btn btn-success" onClick={printAllLabels} style={{ fontSize: '16px', padding: '12px 30px' }}>
            🖨️ Print All {outputs.length} Labels
          </button>
        </div>
      </div>
    </div>
  );
};

export default OutputBarcodes;
