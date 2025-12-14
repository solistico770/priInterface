import fetch from "node-fetch";
import { PriorityReport, getSessionVar } from "../soapClient.js";

/**
 * Get invoice PDF from Priority
 * @param {string} invoiceNumber - Invoice number (e.g., "RT250000347")
 * @param {string} company - Company code (e.g., "sol", "kdb")
 * @param {Object} options - Optional settings
 */
export async function getInvoice(invoiceNumber, company, options = {}) {
    const { sortBy = "לפי מספר החשבונית", debug = false } = options;

    const report = new PriorityReport("WWWSHOWAIV", company, debug);

    try {
        await report.start("H", 0, 0);

        await report.editFields([
            { field: 1, name: "PAR", value: invoiceNumber, type: "Zoom" },
            { field: 2, name: "SRT", value: sortBy, type: "Choose" }
        ]);

        await report.clientContinue();

        const printResult = await report.askPrint({ mode: 2, format: -7, pdf: true, copies: 1 });
        const pdfUrl = getSessionVar("url", printResult);

        const pdfResponse = await fetch(pdfUrl);
        const pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer());

        return { success: true, invoiceNumber, pdfUrl, pdfBuffer };
    } catch (error) {
        return { success: false, invoiceNumber, error: error.message };
    }
}
