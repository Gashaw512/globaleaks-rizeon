import {Injectable, inject} from "@angular/core";
import {
  HttpInterceptor,
  HttpEvent,
  HttpRequest,
  HttpHandler,
  HttpClient,
  HttpErrorResponse,
} from "@angular/common/http";
import {catchError, finalize, from, Observable, of, switchMap, throwError} from "rxjs";
import {TokenResponse} from "@app/models/authentication/token-response";
import {CryptoService} from "@app/shared/services/crypto.service";
import {AuthenticationService} from "@app/services/helper/authentication.service";
import {AppDataService} from "@app/app-data.service";
import {ErrorCodes} from "@app/models/app/error-code";
import {timer} from 'rxjs';
import {DpopService} from "@app/shared/services/dpop.service";

const protectedUrls = [
  "api/wizard",
  "api/auth/authentication",
  "api/auth/type",
  "api/auth/tokenauth",
  "api/user/reset/password",
  "api/recipient/rtip",
  "api/support"
];

@Injectable()
export class appInterceptor implements HttpInterceptor {
  private authenticationService = inject(AuthenticationService);
  private httpClient = inject(HttpClient);
  private cryptoService = inject(CryptoService);
  private dpopService = inject(DpopService);

  private requestPath(url: string): string {
    const path = new URL(url, window.location.href).pathname;
    return path.replace(/^\/t\/[^/]+(?=\/)/, "");
  }

  private requiresDpop(request: HttpRequest<any>): boolean {
    const url = new URL(request.url, window.location.href);
    if (url.origin !== window.location.origin || url.pathname === "/api/auth/token") {
      return false;
    }

    const path = this.requestPath(request.url);
    return request.headers.has("X-Session") ||
      ["/api/auth/authentication", "/api/auth/tokenauth", "/api/auth/receiptauth", "/api/auth/tenantauthswitch"].some(
        endpoint => path === endpoint || path.startsWith(`${endpoint}/`)
      ) || (path === "/api/user/reset/password" && request.method === "PUT");
  }

  private addDpopProof(request: HttpRequest<any>): Observable<HttpRequest<any>> {
    if (!this.requiresDpop(request)) {
      return of(request);
    }

    const accessToken = request.headers.get("X-Session") || undefined;
    return from(this.dpopService.createProof(request.method, this.requestPath(request.url), accessToken)).pipe(
      switchMap(proof => of(request.clone({headers: request.headers.set("DPoP", proof)})))
    );
  }

  private getAcceptLanguageHeader(): string | null {
    const language = sessionStorage.getItem("language");
    if (language) {
      return language;
    } else {
      const url = window.location.href;
      const hashFragment = url.split("#")[1];

      if (hashFragment && hashFragment.includes("lang=")) {
        return hashFragment.split("lang=")[1].split("&")[0];
      } else {
        return "";
      }
    }
  }

  intercept(httpRequest: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    if (httpRequest.url.endsWith("/data/i18n/.json")) {
      return next.handle(httpRequest);
    }

    const authHeader = this.authenticationService.getHeader();
    let authRequest = httpRequest;

    authHeader.keys().forEach(header => {
      const headerValue = authHeader.get(header);
      if (headerValue) {
        authRequest = authRequest.clone({headers: authRequest.headers.set(header, headerValue)});
      }
    });

    authRequest = authRequest.clone({
      headers: authRequest.headers.set("Accept-Language", this.getAcceptLanguageHeader() || ""),
    });

    if (httpRequest.url.includes("api/signup")
      || (httpRequest.url.endsWith("api/auth/receiptauth") && !this.authenticationService.session)
      || protectedUrls.includes(httpRequest.url)) {
      return this.httpClient.post("api/auth/token", {}).pipe(
        switchMap((response) =>
          from(this.cryptoService.proofOfWork(Object.assign(new TokenResponse(), response))).pipe(
            switchMap((ans) => this.addDpopProof(httpRequest.clone({
              headers: httpRequest.headers.set("x-token", `${Object.assign(new TokenResponse(), response).id}:${ans}`)
                .set("Accept-Language", this.getAcceptLanguageHeader() || ""),
            }))),
            switchMap(signedRequest => next.handle(signedRequest))
          )
        )
      );
    } else {
      return this.addDpopProof(authRequest).pipe(
        switchMap(signedRequest => next.handle(signedRequest))
      );
    }
  }
}

@Injectable()
export class ErrorCatchingInterceptor implements HttpInterceptor {
  private authenticationService = inject(AuthenticationService);
  private appDataService = inject(AppDataService);


  intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {

    return next.handle(request)
      .pipe(
        catchError((error: HttpErrorResponse) => {
          if(error.error){
            if (error.error["error_code"] === 10) {
              this.authenticationService.deleteSession();
            } else if (error.error["error_code"] === 6 && this.authenticationService.session) {
              if (this.authenticationService.session.role !== "whistleblower") {
                location.pathname = this.authenticationService.session.homepage;
              }
            }
            this.appDataService.errorCodes = new ErrorCodes(error.error["error_message"], error.error["error_code"], error.error["arguments"]);
          }
          return throwError(() => error);
        })
      );
  }
}

@Injectable()
export class CompletedInterceptor implements HttpInterceptor {
  private appDataService = inject(AppDataService);

  count = 0;

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    if (!req.url.includes("api/auth/")) {
      this.count++;
      this.appDataService.updateShowLoadingPanel(true);
    }

    return next.handle(req).pipe(
      finalize(() => {
        if (!req.url.includes("api/auth/")) {
          if (this.count > 0) {
            this.count--;
	  }

          if (this.count === 0) {
            timer(100).pipe(
              switchMap(() => {
                this.appDataService.updateShowLoadingPanel(false);
                return of(null);
              })
            ).subscribe();
          }
        }
      })
    );
  }
}
