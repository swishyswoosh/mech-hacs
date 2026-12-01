import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

/** Shared startup configuration for the web server and local Bluetooth bridge. */
export function readControllerConfig(
    file: string | URL = new URL('./.env.local', import.meta.url),
    environment: Record<string, string | undefined> = process.env,
) {
    let saved: Record<string, string | undefined> = {};
    try {
        saved = parseEnv(readFileSync(file, 'utf8'));
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    const port = (name: string, fallback: number) => {
        const value = environment[name] ?? saved[name] ?? String(fallback);
        if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
            throw new Error(`${name} must be a port number from 1 to 65535.`);
        }
        return Number(value);
    };
    const webPort = port('MECH_WEB_PORT', 5173);
    const previewPort = port('MECH_PREVIEW_PORT', 5174);
    const bridgePort = port('MECH_BRIDGE_PORT', 5180);
    if (new Set([webPort, previewPort, bridgePort]).size !== 3) {
        throw new Error('Web, preview and bridge must use different ports.');
    }
    return {
        webPort, previewPort, bridgePort,
        bridgeEndpoint: `http://127.0.0.1:${bridgePort}`,
        allowedOrigins: new Set([webPort, previewPort].flatMap(value => [
            new URL(`http://127.0.0.1:${value}`).origin, new URL(`http://localhost:${value}`).origin,
        ])),
    };
}
