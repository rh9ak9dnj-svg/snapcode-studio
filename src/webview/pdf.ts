/**
 * Entry point of the separately bundled PDF module (`media/pdf.js`).
 * It is only executed after the studio injects it on the first PDF export.
 */
import { jsPDF } from 'jspdf';

(globalThis as unknown as { __snapcodeJsPDF?: unknown }).__snapcodeJsPDF = jsPDF;
