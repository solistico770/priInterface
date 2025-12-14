import fetch from "node-fetch";
import { PriorityProcedure, PriorityForm, getSessionVar } from "../soapClient.js";

/**
 * Read data from Priority via INTERFACE procedure
 * @param {string} company - Company code (e.g., "sol", "kdb")
 * @param {Object} options - Optional settings
 */
export async function readFromPriority(company, options = {}) {
    const { interfaceName = "TEST_GETC", formName = "CUSTOMERS", searchValue = "*", debug = false } = options;

    const procedure = new PriorityProcedure("INTERFACE", company, debug);

    try {
        await procedure.start();
        await procedure.editFields(interfaceName);
        await procedure.chooseField(2);

        const linkBase64 = await procedure.chooseField(3);
        const link = getSessionVar("link", linkBase64);
        const linkId = getSessionVar("linkid", linkBase64);

        const form = new PriorityForm(formName, company, debug);
        await form.start(link, linkId);
        await form.query(searchValue);
        await form.save("000125");
        await form.exit();

        const continueResult = await procedure.continue();
        const resultUrl = getSessionVar("url", continueResult);

        const response = await fetch(resultUrl);
        const data = await response.text();

        await procedure.continue();

        return { success: true, data, url: resultUrl };
    } catch (error) {
        return { success: false, error: error.message };
    }
}
