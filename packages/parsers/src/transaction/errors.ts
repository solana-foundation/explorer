export class UnsupportedTransactionVersionError extends Error {
    readonly version: unknown;

    constructor(version: unknown, options?: ErrorOptions) {
        super(`Unsupported transaction version: ${String(version)}`, options);
        this.name = 'UnsupportedTransactionVersionError';
        this.version = version;
    }
}

export class MalformedTransactionError extends Error {
    constructor(message: string, options?: ErrorOptions) {
        super(message, options);
        this.name = 'MalformedTransactionError';
    }
}

export class MissingLoadedAddressesError extends MalformedTransactionError {
    constructor(message: string) {
        super(message);
        this.name = 'MissingLoadedAddressesError';
    }
}

export class MissingTransactionConfigError extends MalformedTransactionError {
    constructor(message: string) {
        super(message);
        this.name = 'MissingTransactionConfigError';
    }
}

export class InvalidTransactionConfigError extends MalformedTransactionError {
    constructor(message: string, options?: ErrorOptions) {
        super(message, options);
        this.name = 'InvalidTransactionConfigError';
    }
}
