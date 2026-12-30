/** The Logger sets this tag on browser captures. The client config's beforeSend drops browser events without this tag. */
export const CLIENT_REPORT_TAG = 'client_report';
export const CLIENT_REPORT_ALLOWED = 'allowed';
/** A failed RPC call that only the browser sees. It has its own sample rate. */
export const CLIENT_REPORT_RPC = 'rpc';
