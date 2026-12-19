import {Component, inject} from "@angular/core";
import {AppDataService} from "@app/app-data.service";
import {AppConfigService} from "@app/services/root/app-config.service";
import {TranslationService} from "@app/services/helper/translation.service";
import {UtilsService} from "@app/shared/services/utils.service";
import {MarkdownComponent} from "ngx-markdown";
import {TranslateModule} from "@ngx-translate/core";
import {TranslatorPipe} from "@app/shared/pipes/translate";
import {StripHtmlPipe} from "@app/shared/pipes/strip-html.pipe";
import {OrderByPipe} from "@app/shared/pipes/order-by.pipe";
import {NgSelectComponent, NgOptionComponent} from "@ng-select/ng-select";
import {FormsModule} from "@angular/forms";
import {NgbTooltipModule} from "@ng-bootstrap/ng-bootstrap";

@Component({
    selector: "src-privacybadge",
    templateUrl: "./privacy-badge.component.html",
    standalone: true,
    imports: [MarkdownComponent, NgbTooltipModule, TranslateModule, TranslatorPipe, StripHtmlPipe, NgSelectComponent, NgOptionComponent, FormsModule, OrderByPipe]
})
export class PrivacyBadgeComponent {
  protected appDataService = inject(AppDataService);
  protected utilsService = inject(UtilsService);
  protected translationService = inject(TranslationService);
  protected appConfigService = inject(AppConfigService);

  public markdown: string;

  constructor() {
    this.markdown = this.appDataService.public.node.custom_privacy_badge_text;
  }

  onChangeLanguage(language: string) {
    this.translationService.setLanguage(language);
    this.appConfigService.reload();
  }
}
