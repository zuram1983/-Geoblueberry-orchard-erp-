/**
 * Barcode Scanner Utility
 *
 * Supports keyboard-wedge mode scanners that type barcodes like keyboard input.
 * Detects rapid character input followed by Enter key.
 */

class BarcodeScanner {
  constructor() {
    this.buffer = '';
    this.timeout = null;
    this.listeners = [];
    this.isListening = false;
    this.minLength = 5; // Minimum barcode length
    this.timeoutDuration = 100; // ms between characters

    // Georgian to Latin keyboard mapping (QWERTY layout)
    this.georgianToLatinMap = {
      // Lowercase Georgian characters
      'ქ': 'Q', 'წ': 'W', 'ე': 'E', 'რ': 'R', 'ტ': 'T', 'ყ': 'Y', 'უ': 'U', 'ი': 'I', 'ო': 'O', 'პ': 'P',
      'ა': 'A', 'ს': 'S', 'დ': 'D', 'ფ': 'F', 'გ': 'G', 'ჰ': 'H', 'ჯ': 'J', 'კ': 'K', 'ლ': 'L',
      'ზ': 'Z', 'ხ': 'X', 'ც': 'C', 'ვ': 'V', 'ბ': 'B', 'ნ': 'N', 'მ': 'M',
      // Uppercase Georgian characters (Shift + key produces different characters)
      'ღ': 'R', 'ჭ': 'W', 'თ': 'T', 'შ': 'S', 'ჟ': 'J', 'ძ': 'Z', 'ჩ': 'C',
      // Georgian Lari currency symbol (often appears instead of L in some contexts)
      '₾': 'L',
      // Numbers and symbols remain the same
      '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
      '-': '-', '_': '_', '.': '.', ',': ',', '/': '/', '\\': '\\', '|': '|', ':': ':', ';': ';'
    };
  }

  /**
   * Normalize Georgian characters to Latin equivalents
   */
  normalizeCharacter(char) {
    // If it's a Georgian character, convert to Latin
    if (this.georgianToLatinMap[char]) {
      return this.georgianToLatinMap[char];
    }
    // Otherwise return as-is
    return char;
  }

  /**
   * Start listening for barcode scans
   */
  start() {
    if (this.isListening) return;

    this.keydownHandler = this.handleKeyDown.bind(this);
    document.addEventListener('keydown', this.keydownHandler);
    this.isListening = true;
    console.log('Barcode scanner started');
  }

  /**
   * Stop listening for barcode scans
   */
  stop() {
    if (!this.isListening) return;

    document.removeEventListener('keydown', this.keydownHandler);
    this.isListening = false;
    this.buffer = '';
    clearTimeout(this.timeout);
    console.log('Barcode scanner stopped');
  }

  /**
   * Handle keyboard input
   */
  handleKeyDown(event) {
    // Ignore if user is typing in an input field (unless it's the scanner input)
    const target = event.target;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable
    ) {
      // Allow if it's a designated scanner input
      if (!target.dataset.scannerInput) {
        return;
      }
    }

    // Clear previous timeout
    clearTimeout(this.timeout);

    // Handle Enter key (scanner sends Enter after barcode)
    if (event.key === 'Enter') {
      if (this.buffer.length >= this.minLength) {
        this.triggerScan(this.buffer);
      }
      this.buffer = '';
      event.preventDefault();
      return;
    }

    // Handle Backspace
    if (event.key === 'Backspace') {
      this.buffer = this.buffer.slice(0, -1);
      return;
    }

    // Add character to buffer
    if (event.key.length === 1) {
      // Normalize Georgian characters to Latin
      const normalizedChar = this.normalizeCharacter(event.key);
      this.buffer += normalizedChar;

      // Auto-trigger after timeout (in case Enter isn't sent)
      this.timeout = setTimeout(() => {
        if (this.buffer.length >= this.minLength) {
          this.triggerScan(this.buffer);
        }
        this.buffer = '';
      }, this.timeoutDuration);
    }
  }

  /**
   * Trigger scan event
   */
  triggerScan(barcode) {
    console.log('Barcode scanned:', barcode);
    this.listeners.forEach((callback) => callback(barcode));
  }

  /**
   * Add scan listener
   */
  onScan(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  /**
   * Remove all listeners
   */
  clearListeners() {
    this.listeners = [];
  }
}

// Singleton instance
const barcodeScanner = new BarcodeScanner();

export default barcodeScanner;

/**
 * Normalize a barcode string by converting Georgian characters to Latin
 * Use this for manual barcode inputs in forms
 */
export const normalizeBarcode = (barcode) => {
  if (!barcode) return barcode;

  const georgianToLatinMap = {
    // Lowercase Georgian characters
    'ქ': 'Q', 'წ': 'W', 'ე': 'E', 'რ': 'R', 'ტ': 'T', 'ყ': 'Y', 'უ': 'U', 'ი': 'I', 'ო': 'O', 'პ': 'P',
    'ა': 'A', 'ს': 'S', 'დ': 'D', 'ფ': 'F', 'გ': 'G', 'ჰ': 'H', 'ჯ': 'J', 'კ': 'K', 'ლ': 'L',
    'ზ': 'Z', 'ხ': 'X', 'ც': 'C', 'ვ': 'V', 'ბ': 'B', 'ნ': 'N', 'მ': 'M',
    // Uppercase Georgian characters (Shift + key produces different characters)
    'ღ': 'R', 'ჭ': 'W', 'თ': 'T', 'შ': 'S', 'ჟ': 'J', 'ძ': 'Z', 'ჩ': 'C',
    // Georgian Lari currency symbol (often appears instead of L in some contexts)
    '₾': 'L',
  };

  return barcode
    .split('')
    .map((char) => georgianToLatinMap[char] || char)
    .join('')
    .toUpperCase(); // Ensure uppercase for consistency
};

/**
 * React Hook for barcode scanning
 */
export const useBarcodeScanner = (onScan, options = {}) => {
  const { enabled = true, autoStart = true } = options;

  React.useEffect(() => {
    if (!enabled || !autoStart) return;

    barcodeScanner.start();

    return () => {
      barcodeScanner.stop();
    };
  }, [enabled, autoStart]);

  React.useEffect(() => {
    if (!enabled || !onScan) return;

    const unsubscribe = barcodeScanner.onScan(onScan);

    return () => {
      unsubscribe();
    };
  }, [enabled, onScan]);

  return {
    startScanner: () => barcodeScanner.start(),
    stopScanner: () => barcodeScanner.stop(),
    isListening: barcodeScanner.isListening,
  };
};
