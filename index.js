#!/usr/bin/env node
import fs from "fs";
import { readFromPriority } from "./actions/readAction.js";
import { writeToPriority } from "./actions/writeAction.js";
import { getInvoice } from "./actions/getInvoiceAction.js";
import { getIndex } from "./actions/getIndexAction.js";

/**
 * Priority Interface Runner
 */

const args = process.argv.slice(2);
const action = args[0];
const debug = args.includes("--debug");

async function main() {
    switch (action) {
        case "index": {
            // node index.js index <customer> <fromDate> <toDate>
            const params = args.filter(a => !a.startsWith("--") && a !== "index");
            if (params.length < 3) {
                console.error("Usage: node index.js index <customer> <fromDate> <toDate> [--debug]");
                console.error("Example: node index.js index Z100 01/01/24 01/01/25 --debug");
                process.exit(1);
            }
            const [customerNumber, fromDate, toDate] = params;
            console.log(`Getting index for ${customerNumber} (${fromDate} - ${toDate})...`);
            const result = await getIndex(customerNumber, fromDate, toDate, { debug });
            if (result.success) {
                const filename = `index_${customerNumber}_${fromDate.replace(/\//g, "-")}_${toDate.replace(/\//g, "-")}.pdf`;
                fs.writeFileSync(filename, result.pdfBuffer);
                console.log(`Index saved to: ${filename}`);
                console.log(`PDF URL: ${result.pdfUrl}`);
            } else {
                console.error("Failed:", result.error);
            }
            break;
        }

        case "invoice": {
            const invoiceNumber = args.find(a => !a.startsWith("--") && a !== "invoice");
            if (!invoiceNumber) {
                console.error("Usage: node index.js invoice <invoiceNumber> [--debug]");
                console.error("Example: node index.js invoice RT250000347 --debug");
                process.exit(1);
            }
            console.log(`Getting invoice ${invoiceNumber}...`);
            const result = await getInvoice(invoiceNumber, { debug });
            if (result.success) {
                const filename = `${invoiceNumber}.pdf`;
                fs.writeFileSync(filename, result.pdfBuffer);
                console.log(`Invoice saved to: ${filename}`);
                console.log(`PDF URL: ${result.pdfUrl}`);
            } else {
                console.error("Failed:", result.error);
            }
            break;
        }

        case "read": {
            const interfaceName = args.find(a => !a.startsWith("--") && a !== "read");
            console.log("Reading from Priority...");
            const result = await readFromPriority({
                interfaceName: interfaceName || undefined,
                debug
            });
            if (result.success) {
                console.log("Data:", result.data);
            } else {
                console.error("Failed:", result.error);
            }
            break;
        }

        case "write": {
            const dataArg = args.find(a => !a.startsWith("--") && a !== "write");
            if (!dataArg) {
                console.error("Usage: node index.js write \"data\" [--debug]");
                process.exit(1);
            }
            console.log("Writing to Priority...");
            const result = await writeToPriority(dataArg, { debug });
            if (result.success) {
                console.log("File:", result.fileName);
                console.log("Message:", result.message);
            } else {
                console.error("Failed:", result.error);
            }
            break;
        }

        default:
            console.log(`
Priority Interface Runner

Usage:
  node index.js invoice <number>                      - Get invoice PDF
  node index.js index <customer> <from> <to>          - Get accounts receivable PDF
  node index.js read [interface]                      - Read data from Priority
  node index.js write "data"                          - Write data to Priority

Options:
  --debug                                             - Show debug output

Examples:
  node index.js invoice RT250000347
  node index.js index Z100 01/01/24 01/01/25
  node index.js read
  node index.js write "key\\tvalue"
            `);
    }
}

main().catch(console.error);
