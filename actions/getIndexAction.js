import fetch from "node-fetch";
import { PriorityReport, getSessionVar } from "../soapClient.js";

/**
 * Get accounts receivable (index) report PDF from Priority
 * @param {string} customerNumber - Customer number (e.g., "Z100")
 * @param {string} fromDate - Start date DD/MM/YY (e.g., "01/01/24")
 * @param {string} toDate - End date DD/MM/YY (e.g., "01/01/25")
 * @param {string} company - Company code (e.g., "sol", "kdb")
 * @param {Object} options - Optional settings
 */
export async function getIndex(customerNumber, fromDate, toDate, company, options = {}) {
    const { currency = "ש\"ח", sortBy = "תאריך מאזן", debug = false } = options;

    const report = new PriorityReport("ACCOUNTS_RECEIVABLE", company, debug);

    try {
        await report.start("H", 0, 1);

        await report.editFields([
            { field: 1, name: "FDT", value: fromDate, type: "Date8" },
            { field: 2, name: "TDT", value: toDate, type: "Date8" },
            { field: 3, name: "CU", value: currency, type: "Choose" },
            { field: 4, name: "CHO", value: sortBy, type: "Choose" },
            { field: 5, name: "PBR", value: "", type: "boolean" }
        ]);

        const filterResult = await report.editFields([
            { field: 1, name: "5", value: customerNumber, type: "Search", operator: "0", operator2: "0" },
            { field: 2, name: "7", value: "", type: "Search", operator: "0", operator2: "0" },
            { field: 3, name: "6", value: "", type: "Choose", operator: "0", operator2: "0" },
            { field: 4, name: "8", value: "", type: "Choose", operator: "0", operator2: "0" }
        ]);

        const base64Result = filterResult["s:Envelope"]["s:Body"]["ProcEditFieldsOKResponse"]["ProcEditFieldsOKResult"];
        const pdfUrl = getSessionVar("url", base64Result);

        const pdfResponse = await fetch(pdfUrl);
        const pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer());

        return { success: true, customerNumber, fromDate, toDate, pdfUrl, pdfBuffer };
    } catch (error) {
        return { success: false, customerNumber, error: error.message };
    }
}
