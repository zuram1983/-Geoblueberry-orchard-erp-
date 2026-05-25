import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../services/AuthContext';
import { receivingAPI, coldStorageAPI, packingAPI, exportAPI } from '../services/api';

const Dashboard = () => {
  const { user, canReceive, canPack, canColdStorageExport } = useAuth();
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    totalPallets: 0,
    totalPalletsWeight: 0,
    coldStoragePallets: 0,
    coldStorageWeight: 0,
    coldStorageOutputs: 0,
    coldStorageOutputsWeight: 0,
    packingBatches: 0,
    packingTotalInput: 0,
    packingTotalOutput: 0,
    exportBatches: 0,
    exportTotalWeight: 0,
    exportedPallets: 0,
    readyForExportPallets: 0,
    varietyStats: [],
    loading: true,
  });

  useEffect(() => {
    loadStats();
  }, []);

  const getVarietyFlagColor = (variety) => {
    const varietyColorMap = {
      'Miss Alice May': 'Red',
      'Blue Ribbon': 'Yellow',
      'Top Shelf': 'Green',
      'Miss Jakie': 'Blue',
      'Blue Ribbon 2': 'Black',
      'Miss Alice May 2': 'White',
      'Suzie Blue': 'Orange',
      'Seqoya Crunch': 'Violet',
      'Valor': 'Pink',
    };
    return varietyColorMap[variety] || 'Orange';
  };

  const getWarmColor = (flagColor) => {
    const warmGradients = {
      'Red': '#e74c3c, #c0392b',
      'Orange': '#e67e22, #d35400',
      'Yellow': '#f39c12, #e67e22',
      'Green': '#f39c12, #27ae60',
      'Blue': '#3498db, #2980b9',
      'Purple': '#9b59b6, #8e44ad',
      'Violet': '#9b59b6, #8e44ad',
      'Pink': '#fd79a8, #e84393',
      'White': '#ecf0f1, #bdc3c7',
      'Black': '#34495e, #2c3e50',
    };
    return warmGradients[flagColor] || '#e67e22, #d35400';
  };

  const loadStats = async () => {
    try {
      const [palletsRes, coldStorageRes, packingRes, exportRes] = await Promise.all([
        receivingAPI.getPallets({}).catch(() => ({ data: [] })),
        coldStorageAPI.getInventory().catch(() => ({ data: [] })),
        packingAPI.getBatches({}).catch(() => ({ data: [] })),
        exportAPI.getBatches({}).catch(() => ({ data: [] })),
      ]);

      const totalPalletsWeight = palletsRes.data.reduce(
        (sum, pallet) => sum + (pallet.current_weight_kg || 0), 0
      );

      let coldStorageCount = 0, coldStorageWeight = 0, coldStorageOutputsCount = 0, coldStorageOutputsWeight = 0;
      coldStorageRes.data.forEach(room => {
        coldStorageCount += room.total_pallets || 0;
        coldStorageOutputsCount += room.total_outputs || 0;
        if (room.pallets) room.pallets.forEach(p => { coldStorageWeight += p.current_weight_kg || 0; });
        if (room.outputs) room.outputs.forEach(o => { coldStorageOutputsWeight += o.weight_kg || 0; });
      });

      const packingTotalInput = packingRes.data.reduce((sum, b) => sum + (b.total_input_kg || 0), 0);
      const packingTotalOutput = packingRes.data.reduce((sum, b) => sum + (b.total_output_kg || 0), 0);
      const exportTotalWeight = exportRes.data.reduce((sum, b) => sum + (b.total_output_kg || 0), 0);
      const exportedPallets = palletsRes.data.filter(p => p.status === 'exported').length;
      const readyForExportPallets = palletsRes.data.filter(p => p.status === 'ready_for_export').length;

      const varietyMap = {};
      palletsRes.data.forEach(pallet => {
        const variety = pallet.variety || 'უცნობი';
        if (!varietyMap[variety]) {
          varietyMap[variety] = { variety, palletCount: 0, totalWeight: 0, flagColor: getVarietyFlagColor(variety) };
        }
        varietyMap[variety].palletCount += 1;
        varietyMap[variety].totalWeight += pallet.current_weight_kg || 0;
      });
      const varietyStats = Object.values(varietyMap).sort((a, b) => b.totalWeight - a.totalWeight);

      setStats({
        totalPallets: palletsRes.data.length, totalPalletsWeight,
        coldStoragePallets: coldStorageCount, coldStorageWeight,
        coldStorageOutputs: coldStorageOutputsCount, coldStorageOutputsWeight,
        packingBatches: packingRes.data.length, packingTotalInput, packingTotalOutput,
        exportBatches: exportRes.data.length, exportTotalWeight, exportedPallets, readyForExportPallets,
        varietyStats, loading: false,
      });
    } catch (err) {
      console.error('Error loading stats:', err);
      setError('მონაცემების ჩატვირთვა ვერ მოხერხდა. შეამოწმეთ სერვერის კავშირი.');
      setStats((prev) => ({ ...prev, loading: false }));
    }
  };

  return (
    <div>
      <div className="page-header">
        <h2>მთავარი პანელი</h2>
        <p>კეთილი იყოს თქვენი დაბრუნება, {user?.name}!</p>
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: '15px' }}>{error}</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px', marginBottom: '25px' }}>
        <div className="card" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white', padding: '15px' }}>
          <h3 style={{ fontSize: '14px', marginBottom: '10px', opacity: 0.9 }}>📦 მიღებული პალეტები</h3>
          <div style={{ fontSize: '28px', fontWeight: 'bold', marginBottom: '8px' }}>{stats.loading ? '...' : stats.totalPallets}</div>
          <div style={{ fontSize: '16px', fontWeight: '500', opacity: 0.95 }}>⚖️ {stats.loading ? '...' : stats.totalPalletsWeight.toLocaleString()} კგ</div>
          <div style={{ marginTop: '8px', fontSize: '11px', opacity: 0.8 }}>ყველა პალეტის საერთო წონა</div>
        </div>

        <div className="card" style={{ background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)', color: 'white', padding: '15px' }}>
          <h3 style={{ fontSize: '14px', marginBottom: '10px', opacity: 0.9 }}>❄️ სამაცივრო</h3>
          <div style={{ fontSize: '28px', fontWeight: 'bold', marginBottom: '8px' }}>{stats.loading ? '...' : stats.coldStoragePallets}</div>
          <div style={{ fontSize: '16px', fontWeight: '500', opacity: 0.95 }}>⚖️ {stats.loading ? '...' : (stats.coldStorageWeight + stats.coldStorageOutputsWeight).toLocaleString()} კგ</div>
          <div style={{ marginTop: '8px', fontSize: '11px', opacity: 0.8 }}>{stats.coldStoragePallets} პალეტი + {stats.coldStorageOutputs} გამოსავალი</div>
        </div>

        <div className="card" style={{ background: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)', color: 'white', padding: '15px' }}>
          <h3 style={{ fontSize: '14px', marginBottom: '10px', opacity: 0.9 }}>📦 შეფუთვის პარტიები</h3>
          <div style={{ fontSize: '28px', fontWeight: 'bold', marginBottom: '8px' }}>{stats.loading ? '...' : stats.packingBatches}</div>
          <div style={{ fontSize: '16px', fontWeight: '500', opacity: 0.95 }}>⚖️ {stats.loading ? '...' : stats.packingTotalOutput.toLocaleString()} კგ</div>
          <div style={{ marginTop: '8px', fontSize: '11px', opacity: 0.8 }}>პარტიებიდან გამოსული საერთო წონა</div>
        </div>

        <div className="card" style={{ background: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)', color: 'white', padding: '15px' }}>
          <h3 style={{ fontSize: '14px', marginBottom: '10px', opacity: 0.9 }}>🚢 ექსპორტი</h3>
          <div style={{ fontSize: '28px', fontWeight: 'bold', marginBottom: '8px' }}>{stats.loading ? '...' : stats.exportBatches}</div>
          <div style={{ fontSize: '16px', fontWeight: '500', opacity: 0.95 }}>⚖️ {stats.loading ? '...' : stats.exportTotalWeight.toLocaleString()} კგ</div>
          <div style={{ marginTop: '8px', fontSize: '11px', opacity: 0.8 }}>
            {stats.loading ? '...' : stats.exportedPallets} პალეტი ექსპორტირებული
            {stats.readyForExportPallets > 0 ? ` · ${stats.readyForExportPallets} მზად` : ''}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '25px' }}>
        <div className="card-header">📊 წონის განაწილება</div>
        <div style={{ padding: '15px' }}>
          {stats.loading ? (
            <p style={{ textAlign: 'center', color: '#666' }}>იტვირთება...</p>
          ) : (
            <div style={{ display: 'grid', gap: '15px' }}>
              {[
                { label: '📦 მიღებული პალეტები', color: '#667eea', gradient: 'linear-gradient(90deg, #667eea 0%, #764ba2 100%)', value: stats.totalPalletsWeight },
                { label: '❄️ სამაცივრო', color: '#f093fb', gradient: 'linear-gradient(90deg, #f093fb 0%, #f5576c 100%)', value: stats.coldStorageWeight + stats.coldStorageOutputsWeight },
                { label: '📦 შეფუთვის გამოსავალი', color: '#4facfe', gradient: 'linear-gradient(90deg, #4facfe 0%, #00f2fe 100%)', value: stats.packingTotalOutput },
                { label: '🚢 ექსპორტი', color: '#38f9d7', gradient: 'linear-gradient(90deg, #43e97b 0%, #38f9d7 100%)', value: stats.exportTotalWeight },
              ].map((item, i) => {
                const maxVal = Math.max(stats.totalPalletsWeight, stats.coldStorageWeight + stats.coldStorageOutputsWeight, stats.packingTotalOutput, stats.exportTotalWeight, 1);
                return (
                  <div key={i}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontWeight: '600', color: item.color, fontSize: '13px' }}>{item.label}</span>
                      <span style={{ fontWeight: 'bold', color: '#333', fontSize: '13px' }}>{item.value.toLocaleString()} კგ</span>
                    </div>
                    <div style={{ width: '100%', height: '22px', background: '#e0e0e0', borderRadius: '11px', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, (item.value / maxVal) * 100)}%`, height: '100%', background: item.gradient, borderRadius: '11px', transition: 'width 0.5s ease' }}></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginBottom: '25px' }}>
        <div className="card-header">🫐 ჯიშების განაწილება</div>
        <div style={{ padding: '15px' }}>
          {stats.loading ? (
            <p style={{ textAlign: 'center', color: '#666' }}>იტვირთება...</p>
          ) : stats.varietyStats.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#666' }}>ჯიშების მონაცემი არ არის</p>
          ) : (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '15px' }}>
                {stats.varietyStats.map((variety, index) => {
                  const warmGradient = getWarmColor(variety.flagColor);
                  return (
                    <div key={index} style={{ padding: '12px', background: `linear-gradient(135deg, ${warmGradient})`, color: 'white', borderRadius: '6px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
                      <div style={{ fontSize: '15px', fontWeight: 'bold', marginBottom: '6px' }}>{variety.variety}</div>
                      <div style={{ fontSize: '22px', fontWeight: 'bold', marginBottom: '4px' }}>{variety.totalWeight.toLocaleString()} კგ</div>
                      <div style={{ fontSize: '12px', opacity: 0.9 }}>{variety.palletCount} პალეტი</div>
                    </div>
                  );
                })}
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: '#f8f9fa', borderBottom: '2px solid #dee2e6' }}>
                      <th style={{ padding: '10px', textAlign: 'left', fontWeight: '600' }}>ჯიში</th>
                      <th style={{ padding: '10px', textAlign: 'center', fontWeight: '600' }}>პალეტები</th>
                      <th style={{ padding: '10px', textAlign: 'right', fontWeight: '600' }}>საერთო წონა (კგ)</th>
                      <th style={{ padding: '10px', textAlign: 'right', fontWeight: '600' }}>საშ./პალეტი (კგ)</th>
                      <th style={{ padding: '10px', textAlign: 'left', fontWeight: '600' }}>% საერთოდან</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.varietyStats.map((variety, index) => {
                      const totalWeight = stats.varietyStats.reduce((sum, v) => sum + v.totalWeight, 0);
                      const percentage = ((variety.totalWeight / totalWeight) * 100).toFixed(1);
                      const avgWeight = (variety.totalWeight / variety.palletCount).toFixed(1);
                      const warmGradient = getWarmColor(variety.flagColor);
                      const barColor = warmGradient.split(',')[0].trim();
                      return (
                        <tr key={index} style={{ borderBottom: '1px solid #dee2e6' }}>
                          <td style={{ padding: '10px', fontWeight: '500' }}>{variety.variety}</td>
                          <td style={{ padding: '10px', textAlign: 'center' }}>{variety.palletCount}</td>
                          <td style={{ padding: '10px', textAlign: 'right', fontWeight: '600' }}>{variety.totalWeight.toLocaleString()}</td>
                          <td style={{ padding: '10px', textAlign: 'right', color: '#666' }}>{avgWeight}</td>
                          <td style={{ padding: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{ flex: 1, height: '16px', background: '#e0e0e0', borderRadius: '8px', overflow: 'hidden' }}>
                                <div style={{ width: `${percentage}%`, height: '100%', background: barColor, borderRadius: '8px', transition: 'width 0.5s ease' }}></div>
                              </div>
                              <span style={{ minWidth: '40px', textAlign: 'right', fontWeight: '600', fontSize: '12px' }}>{percentage}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: '#f8f9fa', fontWeight: 'bold', borderTop: '2px solid #dee2e6' }}>
                      <td style={{ padding: '10px' }}>სულ</td>
                      <td style={{ padding: '10px', textAlign: 'center' }}>{stats.varietyStats.reduce((sum, v) => sum + v.palletCount, 0)}</td>
                      <td style={{ padding: '10px', textAlign: 'right' }}>{stats.varietyStats.reduce((sum, v) => sum + v.totalWeight, 0).toLocaleString()}</td>
                      <td style={{ padding: '10px' }}></td>
                      <td style={{ padding: '10px' }}>100%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">სწრაფი მოქმედებები</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px' }}>
          {canReceive && (
            <Link to="/receiving" style={{ textDecoration: 'none' }}>
              <button className="btn btn-primary" style={{ width: '100%' }}>📦 პალეტის რეგისტრაცია</button>
            </Link>
          )}
          {canColdStorageExport && (
            <Link to="/cold-storage" style={{ textDecoration: 'none' }}>
              <button className="btn btn-primary" style={{ width: '100%' }}>❄️ სამაცივრო</button>
            </Link>
          )}
          {canPack && (
            <Link to="/packing" style={{ textDecoration: 'none' }}>
              <button className="btn btn-primary" style={{ width: '100%' }}>📦 შეფუთვის პარტია</button>
            </Link>
          )}
          {canColdStorageExport && (
            <Link to="/export" style={{ textDecoration: 'none' }}>
              <button className="btn btn-primary" style={{ width: '100%' }}>🚢 ექსპორტი</button>
            </Link>
          )}
          <Link to="/reports" style={{ textDecoration: 'none' }}>
            <button className="btn btn-success" style={{ width: '100%' }}>📊 ანგარიშები</button>
          </Link>
        </div>
      </div>

      <div className="card">
        <div className="card-header">სისტემის ინფორმაცია</div>
        <table>
          <tbody>
            <tr>
              <td><strong>მომხმარებელი:</strong></td>
              <td>{user?.name}</td>
            </tr>
            <tr>
              <td><strong>როლი:</strong></td>
              <td>
                <span className={`badge badge-${user?.role === 'admin' ? 'danger' : user?.role === 'operator' ? 'warning' : 'info'}`}>
                  {user?.role}
                </span>
              </td>
            </tr>
            <tr>
              <td><strong>შიდა ნომერი:</strong></td>
              <td>{user?.internal_number}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Dashboard;
