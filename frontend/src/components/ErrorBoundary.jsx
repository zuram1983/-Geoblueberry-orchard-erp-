import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('React Error Boundary caught:', error, info);
    this.setState({ info });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '40px',
          maxWidth: '700px',
          margin: '60px auto',
          fontFamily: 'Arial, sans-serif'
        }}>
          <div style={{
            background: '#f8d7da',
            border: '2px solid #f5c6cb',
            borderRadius: '8px',
            padding: '30px'
          }}>
            <h2 style={{ color: '#721c24', marginTop: 0 }}>
              Something went wrong
            </h2>
            <p style={{ color: '#721c24', marginBottom: '20px' }}>
              The application encountered an unexpected error. You can try refreshing the page.
            </p>

            {this.state.error && (
              <div style={{
                background: '#fff',
                border: '1px solid #dee2e6',
                borderRadius: '4px',
                padding: '15px',
                marginBottom: '20px',
                fontFamily: 'monospace',
                fontSize: '13px',
                color: '#333',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word'
              }}>
                <strong>Error:</strong> {this.state.error.toString()}
                {this.state.info?.componentStack && (
                  <>
                    {'\n\nComponent Stack:'}
                    {this.state.info.componentStack}
                  </>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => window.location.reload()}
                style={{
                  background: '#dc3545',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '10px 20px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: 'bold'
                }}
              >
                Reload Page
              </button>
              <button
                onClick={() => this.setState({ hasError: false, error: null, info: null })}
                style={{
                  background: '#6c757d',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '10px 20px',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
