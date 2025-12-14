import fetch from "node-fetch";
import { parseStringPromise } from "xml2js";
import { config } from "./config.js";

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const DEFAULT_HEADERS = {
    "accept": "*/*",
    "content-type": "text/xml; charset=UTF-8",
    "tabini": "tabula"
};

function buildSoapEnvelope(bodyContent, company) {
    return `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/">
  <s:Header>
    <WinUser xmlns="PriorityNS"></WinUser>
    <Environment xmlns="PriorityNS">${company}</Environment>
    <SilverLight xmlns="PriorityNS">2</SilverLight>
    <Security s:mustUnderstand="1"
      xmlns:u="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd"
      xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
      <UsernameToken>
        <Username>${config.username}</Username>
        <Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordText">${config.password}</Password>
      </UsernameToken>
    </Security>
  </s:Header>
  <s:Body>
${bodyContent}
  </s:Body>
</s:Envelope>`;
}

export async function sendSoapRequest(soapAction, body, company, debug = false) {
    const envelope = buildSoapEnvelope(body, company);

    if (debug) {
        console.log(`[SOAP] ${company}: ${soapAction.split("/").pop()}`);
    }

    const response = await fetch(config.endpoint, {
        method: "POST",
        headers: { ...DEFAULT_HEADERS, soapaction: soapAction },
        body: envelope
    });

    const text = await response.text();
    if (!response.ok) {
        throw new Error(`SOAP request failed: ${response.status} - ${text}`);
    }

    return parseStringPromise(text, { explicitArray: false });
}

export function getSessionVar(varName, sessionBase64) {
    const sessionData = Buffer.from(sessionBase64, "base64").toString("utf8");
    const lines = sessionData.split(/\r?\n/);
    const index = lines.findIndex(line => line.trim() === varName);
    if (index === -1 || index + 1 >= lines.length) {
        throw new Error(`Variable "${varName}" not found in session data`);
    }
    return lines[index + 1].trim();
}

export function toBase64(str) {
    return Buffer.from(str, "utf-8").toString("base64");
}

export function encodePriorityXml(xml) {
    const prefixBuffer = Buffer.from([0x02]);
    const xmlBuffer = Buffer.from(xml, "utf-8");
    return Buffer.concat([prefixBuffer, xmlBuffer]).toString("base64");
}

export const SOAP_ACTIONS = {
    ProcStart: "http://tempuri.org/IWCFService/ProcStart",
    ProcNewReport: "http://tempuri.org/IWCFService/ProcNewReport",
    ProcEditFieldsOK: "http://tempuri.org/IWCFService/ProcEditFieldsOK",
    ProcChooseFieldsOK: "http://tempuri.org/IWCFService/ProcChooseFieldsOK",
    ProcContinue: "http://tempuri.org/IWCFService/ProcContinue",
    ProcClientContinue: "http://tempuri.org/IWCFService/ProcClientContinue",
    ProcAskPrintOK: "http://tempuri.org/IWCFService/ProcAskPrintOK",
    ProcUploadFile: "http://tempuri.org/IWCFService/ProcUploadFile",
    FormStartEx: "http://tempuri.org/IWCFService/FormStartEx",
    FormQuery: "http://tempuri.org/IWCFService/FormQuery",
    FormSave: "http://tempuri.org/IWCFService/FormSave",
    FormExitForm: "http://tempuri.org/IWCFService/FormExitForm"
};

/**
 * Priority Procedure Client
 */
export class PriorityProcedure {
    constructor(procedureName, company, debug = false) {
        this.procedureName = procedureName;
        this.company = company;
        this.debug = debug;
        this.sessionId = null;
    }

    async start() {
        const body = `<ProcStart xmlns="http://tempuri.org/">
    <type>P</type>
    <ename>${this.procedureName}</ename>
    <debug>false</debug>
    <repexec>0</repexec>
    <avoidmessages>true</avoidmessages>
  </ProcStart>`;

        const result = await sendSoapRequest(SOAP_ACTIONS.ProcStart, body, this.company, this.debug);
        const base64 = result["s:Envelope"]["s:Body"]["ProcStartResponse"]["ProcStartResult"];
        this.sessionId = getSessionVar("session", base64);
        return this.sessionId;
    }

    async editFields(interfaceName) {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NewDataSet>
  <EditField>
    <field>1</field>
    <value>${interfaceName}</value>
    <operator>0</operator>
    <value2></value2>
    <name>EIN</name>
    <type>Search</type>
    <operator2>0</operator2>
  </EditField>
</NewDataSet>
`;
        const body = `<ProcEditFieldsOK xmlns="http://tempuri.org/">
    <session>${this.sessionId}</session>
    <save>false</save>
    <xml>${encodePriorityXml(xml)}</xml>
  </ProcEditFieldsOK>`;

        return sendSoapRequest(SOAP_ACTIONS.ProcEditFieldsOK, body, this.company, this.debug);
    }

    async chooseField(fieldNumber) {
        const body = `<ProcChooseFieldsOK xmlns="http://tempuri.org/">
    <session>${this.sessionId}</session>
    <field>${fieldNumber}</field>
  </ProcChooseFieldsOK>`;

        const result = await sendSoapRequest(SOAP_ACTIONS.ProcChooseFieldsOK, body, this.company, this.debug);
        return result["s:Envelope"]["s:Body"]["ProcChooseFieldsOKResponse"]["ProcChooseFieldsOKResult"];
    }

    async continue() {
        const body = `<ProcContinue xmlns="http://tempuri.org/">
    <session>${this.sessionId}</session>
  </ProcContinue>`;

        const result = await sendSoapRequest(SOAP_ACTIONS.ProcContinue, body, this.company, this.debug);
        return result["s:Envelope"]["s:Body"]["ProcContinueResponse"]["ProcContinueResult"];
    }

    async uploadFile(content, mode = 0) {
        const base64Content = mode === 2 ? "Ag==" : toBase64(toBase64(content));

        const body = `<ProcUploadFile xmlns="http://tempuri.org/">
    <session>${this.sessionId}</session>
    <mode>${mode}</mode>
    <base64>${base64Content}</base64>
  </ProcUploadFile>`;

        const result = await sendSoapRequest(SOAP_ACTIONS.ProcUploadFile, body, this.company, this.debug);
        return result["s:Envelope"]["s:Body"]["ProcUploadFileResponse"]["ProcUploadFileResult"];
    }
}

/**
 * Priority Form Client
 */
export class PriorityForm {
    constructor(formName, company, debug = false) {
        this.formName = formName;
        this.company = company;
        this.debug = debug;
        this.sessionId = null;
        this.link = null;
        this.linkId = null;
    }

    async start(link, linkId) {
        this.link = link.replace(/\\/g, "\\\\");
        this.linkId = linkId;

        const body = `<FormStartEx xmlns="http://tempuri.org/">
    <form>${this.formName}</form>
    <scrwidth>-1</scrwidth>
    <link>${this.link}</link>
    <linkid>${this.linkId}</linkid>
    <zoomcolumn>0</zoomcolumn>
    <zoomname></zoomname>
    <debug>false</debug>
    <sendtitles>false</sendtitles>
    <zoomvalue></zoomvalue>
    <popup>false</popup>
  </FormStartEx>`;

        const result = await sendSoapRequest(SOAP_ACTIONS.FormStartEx, body, this.company, this.debug);
        const base64 = result["s:Envelope"]["s:Body"]["FormStartExResponse"]["FormStartExResult"];
        this.sessionId = getSessionVar("session", base64);
        return this.sessionId;
    }

    async query(searchValue = "*") {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NewDataSet>
  <Operations><session>${this.sessionId}</session></Operations>
  <Operation><field>1</field><line>1</line><curtab>0</curtab><value></value><active>1</active><key>-29</key><drawn>0</drawn></Operation>
  <Operation><field>1</field><line>2</line><curtab>0</curtab><value>${searchValue}</value><active>-1</active><key>0</key><drawn>0</drawn></Operation>
  <Operation><field>1</field><line>2</line><curtab>0</curtab><value>${searchValue}</value><active>-1</active><key>0</key><drawn>0</drawn></Operation>
</NewDataSet>`;

        const body = `<FormQuery xmlns="http://tempuri.org/">
    <statexml>${encodePriorityXml(xml)}</statexml>
    <field>1</field><line>2</line><alen>2</alen><wkey>7</wkey><first>1</first><last>116</last><gotofld>0</gotofld><gotoline>0</gotoline>
  </FormQuery>`;

        return sendSoapRequest(SOAP_ACTIONS.FormQuery, body, this.company, this.debug);
    }

    async save(value) {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>

<NewDataSet>
  <Operations><session>${this.sessionId}</session></Operations>
  <Operation><field>1</field><line>1</line><curtab>0</curtab><value>${value}</value><active>1</active><key>0</key><drawn>0</drawn></Operation>
</NewDataSet>`;

        const body = `<FormSave xmlns="http://tempuri.org/">
    <statexml>${encodePriorityXml(xml)}</statexml>
    <link>${this.link}</link>
    <thisline>false</thisline>
  </FormSave>`;

        return sendSoapRequest(SOAP_ACTIONS.FormSave, body, this.company, this.debug);
    }

    async exit() {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <NewDataSet><Operations><session>${this.sessionId}</session></Operations></NewDataSet>`;

        const body = `<FormExitForm xmlns="http://tempuri.org/">
    <statexml>${encodePriorityXml(xml)}</statexml>
  </FormExitForm>`;

        return sendSoapRequest(SOAP_ACTIONS.FormExitForm, body, this.company, this.debug);
    }
}

/**
 * Priority Report Client
 */
export class PriorityReport {
    constructor(reportName, company, debug = false) {
        this.reportName = reportName;
        this.company = company;
        this.debug = debug;
        this.sessionId = null;
    }

    async start(mode = "H", format = 0, pdf = 0) {
        const body = `<ProcNewReport xmlns="http://tempuri.org/">
    <type>P</type>
    <ename>${this.reportName}</ename>
    <debug>false</debug>
    <mode>${mode}</mode>
    <format>${format}</format>
    <zoomvalue></zoomvalue>
    <pdf>${pdf}</pdf>
  </ProcNewReport>`;

        const result = await sendSoapRequest(SOAP_ACTIONS.ProcNewReport, body, this.company, this.debug);
        const base64 = result["s:Envelope"]["s:Body"]["ProcNewReportResponse"]["ProcNewReportResult"];
        this.sessionId = getSessionVar("session", base64);
        return this.sessionId;
    }

    async editFields(fields) {
        let fieldsXml = "";
        for (const f of fields) {
            const op = f.operator !== undefined ? f.operator : (f.type === "Choose" || f.type === "Date8" || f.type === "boolean" ? "" : "0");
            const op2 = f.operator2 !== undefined ? f.operator2 : (f.type === "Choose" || f.type === "Date8" || f.type === "boolean" ? "" : "0");
            fieldsXml += `  <EditField>
    <field>${f.field || 1}</field>
    <value>${f.value}</value>
    <operator>${op}</operator>
    <value2></value2>
    <name>${f.name}</name>
    <type>${f.type || "Zoom"}</type>
    <operator2>${op2}</operator2>
  </EditField>
`;
        }

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NewDataSet>
${fieldsXml}</NewDataSet>
`;
        const body = `<ProcEditFieldsOK xmlns="http://tempuri.org/">
    <session>${this.sessionId}</session>
    <save>false</save>
    <xml>${encodePriorityXml(xml)}</xml>
  </ProcEditFieldsOK>`;

        return sendSoapRequest(SOAP_ACTIONS.ProcEditFieldsOK, body, this.company, this.debug);
    }

    async clientContinue() {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NewDataSet>
</NewDataSet>
`;
        const body = `<ProcClientContinue xmlns="http://tempuri.org/">
    <session>${this.sessionId}</session>
    <data>${encodePriorityXml(xml)}</data>
  </ProcClientContinue>`;

        const result = await sendSoapRequest(SOAP_ACTIONS.ProcClientContinue, body, this.company, this.debug);
        return result["s:Envelope"]["s:Body"]["ProcClientContinueResponse"]["ProcClientContinueResult"];
    }

    async askPrint(options = {}) {
        const { mode = 2, format = -7, sendattach = false, copies = 1, pdf = true, sign = false, quick = false } = options;

        const body = `<ProcAskPrintOK xmlns="http://tempuri.org/">
    <session>${this.sessionId}</session>
    <mode>${mode}</mode>
    <format>${format}</format>
    <sendattach>${sendattach}</sendattach>
    <copies>${copies}</copies>
    <pdf>${pdf}</pdf>
    <sign>${sign}</sign>
    <quick>${quick}</quick>
  </ProcAskPrintOK>`;

        const result = await sendSoapRequest(SOAP_ACTIONS.ProcAskPrintOK, body, this.company, this.debug);
        return result["s:Envelope"]["s:Body"]["ProcAskPrintOKResponse"]["ProcAskPrintOKResult"];
    }
}
