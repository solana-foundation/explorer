import { z, ZodError } from 'zod';

import { defaultCluster, type EnabledClusterNames, SUPPORTED_CLUSTERS, type SupportedCluster } from '../config.js';

// Zod confined here: the MCP SDK requires it for inputSchema; a swap-out stays local to this file.
// Factory (not a module-scope const) keeps importing the package side-effect-free for tree-shaking.
export function pingInputSchema(): z.ZodDefault<z.ZodOptional<z.ZodObject<{}, z.core.$strict>>> {
    return z.object({}).strict().optional().default({});
}

/** The advertised `cluster` enum is the deployment's enabled set, not every cluster the package can reach. */
export function inspectEntityInputSchema(clusterNames: EnabledClusterNames = SUPPORTED_CLUSTERS): z.ZodObject<
    {
        cluster: z.ZodDefault<z.ZodOptional<z.ZodEnum<{ [K in SupportedCluster]: K }>>>;
        identifier: z.ZodString;
    },
    z.core.$strict
> {
    return z
        .object({
            cluster: z.enum(clusterNames).optional().default(defaultCluster(clusterNames)),
            identifier: z.string().min(1).max(128),
        })
        .strict();
}

/** Flattens a schema validation failure into a "field: message" summary; undefined when the error is not one. */
export function formatSchemaValidationError(error: unknown): string | undefined {
    if (!(error instanceof ZodError)) {
        return undefined;
    }
    return error.issues
        .map(issue => {
            const field = issue.path.join('.');
            return field ? `${field}: ${issue.message}` : issue.message;
        })
        .join('; ');
}
