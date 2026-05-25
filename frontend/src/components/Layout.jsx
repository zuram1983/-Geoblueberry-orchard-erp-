import React from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { useAuth } from '../services/AuthContext';

const Layout = () => {
  const { user, logout, isAdmin, canReceive, canPack, canColdStorageExport } = useAuth();

  return (
    <div className="app-container">
      {/* Sidebar */}
      <nav className="sidebar">
        <div className="sidebar-header">
          <h1>🫐 მოცვის მართვა</h1>
          <div className="user-info">
            {user?.name} ({user?.role})
          </div>
        </div>

        <ul className="nav-menu">
          <li>
            <NavLink to="/">მთავარი</NavLink>
          </li>

          {canReceive && (
            <li>
              <NavLink to="/receiving">მიღება</NavLink>
            </li>
          )}

          {canColdStorageExport && (
            <li>
              <NavLink to="/cold-storage">სამაცივრე კამერები</NavLink>
            </li>
          )}

          {canPack && (
            <li>
              <NavLink to="/packing">სორტირება და შეფუთვა</NavLink>
            </li>
          )}

          {canColdStorageExport && (
            <li>
              <NavLink to="/export">ექსპორტი</NavLink>
            </li>
          )}

          <li>
            <NavLink to="/reports">ანგარიშები</NavLink>
          </li>

          {isAdmin && (
            <>
              <li>
                <NavLink to="/master-data">ძირითადი მონაცემები</NavLink>
              </li>
              <li>
                <NavLink to="/users">მომხმარებლები</NavLink>
              </li>
            </>
          )}
        </ul>

        <button className="logout-btn" onClick={logout}>
          გასვლა
        </button>
      </nav>

      {/* Main content */}
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;
