import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

/**
 * BarcodeDisplay Component
 * Generates and displays a scannable barcode using Code 128 format
 */
const BarcodeDisplay = ({ value, width = 2, height = 80, displayValue = true }) => {
  const barcodeRef = useRef(null);

  useEffect(() => {
    if (barcodeRef.current && value) {
      try {
        JsBarcode(barcodeRef.current, value, {
          format: 'CODE128',
          width: width,
          height: height,
          displayValue: displayValue,
          fontSize: 16,
          margin: 10,
        });
      } catch (error) {
        console.error('Error generating barcode:', error);
      }
    }
  }, [value, width, height, displayValue]);

  if (!value) {
    return null;
  }

  return (
    <div style={{ textAlign: 'center', padding: '10px', background: 'white' }}>
      <svg ref={barcodeRef}></svg>
    </div>
  );
};

/**
 * PrintableBarcode Component
 * Creates a printable barcode label with additional information
 */
export const PrintableBarcode = ({
  barcode,
  combination,
  lot,
  variety,
  date,
  weight,
  title = "Pallet Barcode"
}) => {
  const printLabel = () => {
    const printWindow = window.open('', '', 'width=800,height=600');
    const content = document.getElementById('printable-barcode').innerHTML;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${title} - ${barcode}</title>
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
              button { display: none; }
            }
          </style>
        </head>
        <body>
          ${content}
          <script>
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
    <div style={{ marginTop: '20px' }}>
      <div id="printable-barcode">
        <div className="label-container">
          <div className="label-title">{title}</div>

          <div className="barcode-section">
            <BarcodeDisplay value={barcode} width={3} height={100} displayValue={true} />
          </div>

          <table className="info-table">
            <tbody>
              {combination && (
                <tr>
                  <td>Combination Code</td>
                  <td>{combination}</td>
                </tr>
              )}
              {lot && (
                <tr>
                  <td>Lot Number</td>
                  <td>{lot}</td>
                </tr>
              )}
              {variety && (
                <tr>
                  <td>Variety</td>
                  <td>{variety}</td>
                </tr>
              )}
              {date && (
                <tr>
                  <td>Date</td>
                  <td>{date}</td>
                </tr>
              )}
              {weight && (
                <tr>
                  <td>Weight</td>
                  <td>{weight} kg</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ textAlign: 'center', marginTop: '20px' }}>
        <button className="btn btn-primary" onClick={printLabel} style={{ fontSize: '16px', padding: '12px 30px' }}>
          🖨️ Print Label
        </button>
      </div>
    </div>
  );
};

export default BarcodeDisplay;
