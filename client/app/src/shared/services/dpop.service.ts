import {Injectable} from "@angular/core";

@Injectable({providedIn: "root"})
export class DpopService {
  private keyPair: CryptoKeyPair | null = null;
  private publicJwk: JsonWebKey | null = null;
  private keyGeneration: Promise<void> | null = null;

  async createKeyPair(): Promise<void> {
    this.keyPair = null;
    this.publicJwk = null;
    this.keyGeneration = null;
    await this.ensureKeyPair();
  }

  clear(): void {
    this.keyPair = null;
    this.publicJwk = null;
    this.keyGeneration = null;
  }

  async createProof(method: string, htu: string, accessToken?: string): Promise<string> {
    await this.ensureKeyPair();
    const keyPair = this.keyPair;
    const publicJwk = this.publicJwk;
    if (!keyPair || !publicJwk) {
      throw new Error("DPoP key generation failed");
    }

    const jwk = {
      kty: publicJwk.kty,
      crv: publicJwk.crv,
      x: publicJwk.x,
      y: publicJwk.y
    };
    const header = this.base64Url(new TextEncoder().encode(JSON.stringify({typ: "dpop+jwt", alg: "ES256", jwk})));
    const claims: {htm: string, htu: string, iat: number, jti: string, ath?: string} = {
      htm: method.toUpperCase(),
      htu,
      iat: Math.floor(Date.now() / 1000),
      jti: this.randomId()
    };

    if (accessToken) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(accessToken));
      claims.ath = this.base64Url(new Uint8Array(digest));
    }

    const payload = this.base64Url(new TextEncoder().encode(JSON.stringify(claims)));
    const signingInput = `${header}.${payload}`;
    const signature = await crypto.subtle.sign(
      {name: "ECDSA", hash: "SHA-256"},
      keyPair.privateKey,
      new TextEncoder().encode(signingInput)
    );
    const signatureBytes = new Uint8Array(signature);

    // WebCrypto's ECDSA signature encoding is IEEE P1363 (R || S), matching
    // the raw ES256 signature format validated by the backend.
    if (signatureBytes.length !== 64) {
      throw new Error("Unsupported WebCrypto ES256 signature encoding");
    }

    return `${signingInput}.${this.base64Url(signatureBytes)}`;
  }

  private async ensureKeyPair(): Promise<void> {
    if (this.keyPair && this.publicJwk) {
      return;
    }

    if (!this.keyGeneration) {
      this.keyGeneration = crypto.subtle.generateKey(
        {name: "ECDSA", namedCurve: "P-256"},
        false,
        ["sign", "verify"]
      ).then(async pair => {
        this.keyPair = pair;
        this.publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
      }).finally(() => {
        this.keyGeneration = null;
      });
    }

    await this.keyGeneration;
  }

  private randomId(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return this.base64Url(bytes);
  }

  private base64Url(bytes: Uint8Array): string {
    let binary = "";
    bytes.forEach(byte => binary += String.fromCharCode(byte));
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
}
