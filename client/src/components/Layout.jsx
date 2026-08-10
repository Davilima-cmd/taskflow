import Sidebar from './Sidebar';
import Header from './Header';

export default function Layout({ children }) {
  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-main, #0f0f12)' }}>
      {/* Sidebar Lateral */}
      <Sidebar />

      {/* Area Conteúdo Principal */}
      <div 
        style={{ 
          flex: 1, 
          display: 'flex', 
          flexDirection: 'column', 
          minWidth: 0,
          height: '100vh' // Garante altura total da viewport
        }}
      >
        <Header />
        
        {/* Conteúdo Dinâmico */}
        <main 
          style={{ 
            flex: 1, 
            padding: '24px', 
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
