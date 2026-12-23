import {Injectable, inject} from "@angular/core";
import {Router, UrlTree} from "@angular/router";
import {Observable} from "rxjs";
import {AuthenticationService} from "@app/services/helper/authentication.service";
import {AppConfigService} from "@app/services/root/app-config.service";
import {UtilsService} from "@app/shared/services/utils.service";

@Injectable({providedIn: "root"})
export class InvestigatorGuard {
  private utils = inject(UtilsService);
  private appConfig = inject(AppConfigService);
  private router = inject(Router);
  private auth = inject(AuthenticationService);

  canActivate(): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    if (!this.auth.session) {
      this.utils.routeGuardRedirect();
      return false;
    }
    if (this.auth.session.role !== "investigator") {
      this.router.navigateByUrl("/login").then();
      return false;
    }
    this.appConfig.setPage(this.router.url);
    return true;
  }
}
