import { PriorityProcedure, getSessionVar } from "../soapClient.js";
import { interfaceConfig } from "../config.js";

/**
 * Write data to Priority via INTERFACE procedure
 * Flow: ProcStart -> EditFields -> ChooseField(1) -> ChooseField(3) -> UploadFile(mode=0) -> UploadFile(mode=2)
 */
export async function writeToPriority(data, options = {}) {
    const {
        interfaceName = interfaceConfig.writeInterface,
        debug = false
    } = options;

    const procedure = new PriorityProcedure(interfaceConfig.procedureName, interfaceConfig.procedureType, debug);

    try {
        // Step 1: Start procedure
        await procedure.start();

        // Step 2: Set interface name
        await procedure.editFields(interfaceName);

        // Step 3: Choose field 1 (write mode)
        await procedure.chooseField(1);

        // Step 4: Choose field 3
        await procedure.chooseField(3);

        // Step 5: Upload file with data (mode=0)
        const uploadResult = await procedure.uploadFile(data, 0);
        const fileName = getSessionVar("file", uploadResult);

        if (debug) {
            console.log(`[Write] Uploaded file: ${fileName}`);
        }

        // Step 6: Finalize upload (mode=2)
        const finalizeResult = await procedure.uploadFile("", 2);
        const message = getSessionVar("message", finalizeResult);

        if (debug) {
            console.log(`[Write] Result message: ${message}`);
        }

        return {
            success: true,
            fileName: fileName,
            message: message
        };

    } catch (error) {
        return {
            success: false,
            error: error.message
        };
    }
}
