import React, { useState, useEffect } from 'react';
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import DashboardView from './components/dashboard/DashboardView';
import CustomerList from './components/customers/CustomerList';
import ServiceRequestList from './components/requests/ServiceRequestList';
import { fetchHealthCheck } from './services/api';
import './styles/layout.css';
import './styles/dashboard.css';
import './styles/customers.css';
import './styles/requests.css';

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [systemHealth, setSystemHealth] = useState({
    status: 'checking',
    dbConnected: false,
  });

  useEffect(() => {
    let ignore = false;

    async function checkHealth() {
      try {
        const res = await fetchHealthCheck();
        if (!ignore) {
          const isDbConnected = res?.database?.status === 'connected';
          setSystemHealth({
            status: res?.status === 'ok' ? 'online' : 'degraded',
            dbConnected: isDbConnected,
          });
        }
      } catch {
        if (!ignore) {
          setSystemHealth({
            status: 'offline',
            dbConnected: false,
          });
        }
      }
    }

    checkHealth();
    return () => {
      ignore = true;
    };
  }, [isRefreshing]);

  const getHeaderInfo = () => {
    switch (activeTab) {
      case 'customers':
        return {
          title: 'Customers Directory',
          subtitle: 'Directory of registered client organizations and contacts',
        };
      case 'requests':
        return {
          title: 'Service Requests',
          subtitle: 'Ticketing queues, assignment dispatch, and resolution tracking',
        };
      case 'dashboard':
      default:
        return {
          title: 'Dashboard Overview',
          subtitle: 'Real-time operational CRM and service tracking metrics',
        };
    }
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
  };

  const headerInfo = getHeaderInfo();

  return (
    <div className="crm-layout">
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tabId) => setActiveTab(tabId)}
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        systemHealth={systemHealth}
      />

      {/* Main Content Area */}
      <div className="crm-main-container">
        <Header
          title={headerInfo.title}
          subtitle={headerInfo.subtitle}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={activeTab === 'dashboard' ? handleRefresh : null}
          refreshing={isRefreshing}
          systemHealth={systemHealth}
        />

        <main className="crm-main-body">
          {activeTab === 'dashboard' && (
            <DashboardView
              isRefreshing={isRefreshing}
              setRefreshing={setIsRefreshing}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'customers' && <CustomerList />}

          {activeTab === 'requests' && <ServiceRequestList />}
        </main>
      </div>
    </div>
  );
}

export default App;
