import {Component, Input, OnInit, inject} from "@angular/core";
import {FormsModule} from "@angular/forms";
import {HttpService} from "@app/shared/services/http.service";
import {TranslatorPipe} from "@app/shared/pipes/translate";
import {WbFile} from "@app/models/app/shared-public-model";

@Component({
  selector: "src-investigation-intake",
  standalone: true,
  imports: [FormsModule, TranslatorPipe],
  template: `
    <section class="card my-3">
      <div class="card-body">
        <h2 class="h5">{{ 'Investigation assignment' | translate }}</h2>
        @if (!caseId) {
          <label class="form-label" for="investigator-select">{{ 'Investigator' | translate }}</label>
          <select id="investigator-select" class="form-select mb-2" [(ngModel)]="investigatorId">
            <option value="">{{ 'Select investigator' | translate }}</option>
            @for (user of investigators; track user.id) {
              <option [value]="user.id">{{ user.name }}</option>
            }
          </select>
          <label class="form-label" for="investigation-reason">{{ 'Assignment reason' | translate }}</label>
          <textarea id="investigation-reason" class="form-control mb-2" [(ngModel)]="reason"></textarea>
          <button class="btn btn-primary" [disabled]="!investigatorId" (click)="assign()">{{ 'Assign investigator' | translate }}</button>
        } @else {
          <p>{{ 'Status' | translate }}: {{ caseStatus }} · {{ caseSummary || ('Disclosure not prepared' | translate) }}</p>
          <label class="form-label" for="investigator-reassign">{{ 'Assigned investigator' | translate }}</label>
          <div class="input-group mb-2">
            <select id="investigator-reassign" class="form-select" [(ngModel)]="investigatorId">
              @for (user of investigators; track user.id) {
                <option [value]="user.id">{{ user.name }}</option>
              }
            </select>
            <button class="btn btn-outline-secondary" (click)="reassign()">{{ 'Reassign' | translate }}</button>
          </div>
          <label class="form-label" for="disclosure-summary">{{ 'Investigation summary' | translate }}</label>
          <textarea id="disclosure-summary" class="form-control mb-2" [(ngModel)]="summary"></textarea>
          <label class="form-label" for="disclosure-content">{{ 'Approved investigation information' | translate }}</label>
          <textarea id="disclosure-content" class="form-control mb-2" rows="8" [(ngModel)]="content"></textarea>
          <button class="btn btn-outline-primary me-2" (click)="saveDisclosure(false)">{{ 'Save draft' | translate }}</button>
          <button class="btn btn-primary" [disabled]="!summary.trim() || !content.trim()" (click)="saveDisclosure(true)">{{ 'Approve disclosure' | translate }}</button>
          @if (disclosureVersions.length) {
            <section class="mt-3" aria-labelledby="disclosure-history-heading">
              <h3 id="disclosure-history-heading" class="h6">{{ 'Disclosure approval history' | translate }}</h3>
              @for (version of disclosureVersions; track version.version) {
                <details class="border rounded p-2 mb-2">
                  <summary>{{ 'Version' | translate }} {{ version.version }} · {{ (version.approved ? 'Approved' : 'Draft') | translate }} · {{ version.created_at }}</summary>
                  <p class="fw-semibold mt-2">{{ version.summary }}</p>
                  <p class="text-break" style="white-space: pre-wrap">{{ version.content }}</p>
                </details>
              }
            </section>
          }
          <fieldset class="mb-2 mt-3">
            <legend class="form-label">{{ 'Approved attachments' | translate }}</legend>
            <p class="text-muted small">{{ 'Selected files are copied without modifying embedded metadata. Review and sanitize sensitive file contents before approval.' | translate }}</p>
            @for (file of attachmentCandidates; track file.id) {
              <label class="form-check d-block"><input class="form-check-input" type="checkbox" [value]="file.id" [checked]="selectedAttachmentIds.includes(file.id)" (change)="toggleAttachment(file.id, $event)"> {{ file.name }}</label>
            }
          </fieldset>
          <section class="mt-3" aria-labelledby="investigation-findings-heading">
            <h3 id="investigation-findings-heading" class="h6">{{ 'Investigator findings' | translate }}</h3>
            @if (findings) { <p class="border rounded p-2 text-break" style="white-space: pre-wrap">{{ findings }}</p> }
            <p>{{ 'Status' | translate }}: {{ caseStatus | translate }} @if (reviewDecision) { · {{ reviewDecision | translate }} }</p>
            <label class="form-label" for="investigation-review-comment">{{ 'Receiver review or message' | translate }}</label>
            <textarea id="investigation-review-comment" class="form-control mb-2" [(ngModel)]="messageDraft" rows="3"></textarea>
            @if (caseStatus === 'awaiting_review') {
              <button type="button" class="btn btn-outline-primary me-2 mb-2" (click)="review('clarification')">{{ 'Request clarification' | translate }}</button>
              <button type="button" class="btn btn-outline-primary me-2 mb-2" (click)="review('request_changes')">{{ 'Return for further work' | translate }}</button>
              <button type="button" class="btn btn-success me-2 mb-2" (click)="review('accept')">{{ 'Accept findings' | translate }}</button>
              <button type="button" class="btn btn-secondary mb-2" (click)="review('close')">{{ 'Close investigation' | translate }}</button>
            } @else if (caseStatus === 'completed') {
              <button type="button" class="btn btn-outline-primary me-2 mb-2" (click)="review('reopen')">{{ 'Reopen investigation' | translate }}</button>
              <button type="button" class="btn btn-primary mb-2" [disabled]="!messageDraft.trim()" (click)="sendMessage()">{{ 'Send internal message' | translate }}</button>
            } @else {
              <button type="button" class="btn btn-primary mb-2" [disabled]="!messageDraft.trim()" (click)="sendMessage()">{{ 'Send internal message' | translate }}</button>
            }
            <div class="mt-2" aria-live="polite">
              @for (message of messages; track message.creation_date) {
                <p class="border rounded p-2 text-break"><small>{{ message.author_id === investigatorId ? ('Investigator' | translate) : ('Receiver' | translate) }}</small><br>{{ message.content }}</p>
              }
            </div>
          </section>
        }
        @if (message) { <div class="mt-2" role="status">{{ message | translate }}</div> }
      </div>
    </section>
  `
})
export class InvestigationIntakeComponent implements OnInit {
  @Input({required: true}) internaltipId: string;
  @Input() attachmentCandidates: WbFile[] = [];
  private http = inject(HttpService);
  investigators: {id: string, name: string}[] = [];
  caseId = "";
  investigatorId = "";
  reason = "";
  summary = "";
  content = "";
  caseSummary = "";
  caseStatus = "assigned";
  message = "";
  selectedAttachmentIds: string[] = [];
  findings = "";
  messages: any[] = [];
  messageDraft = "";
  reviewDecision = "";
  disclosureVersions: any[] = [];

  ngOnInit(): void {
    this.http.investigationUsers().subscribe(users => this.investigators = users);
    this.http.receiverInvestigations().subscribe(cases => {
      const assigned = cases.find(item => item.internaltip_id === this.internaltipId);
      if (assigned) {
        this.caseId = assigned.id;
        this.investigatorId = assigned.investigator_id;
        this.reason = assigned.assignment_reason;
        this.caseSummary = assigned.summary;
        this.caseStatus = assigned.status;
        this.http.receiverInvestigation(assigned.id).subscribe(details => {
          this.summary = details.summary;
          this.content = details.content;
          this.selectedAttachmentIds = details.attachment_ids || [];
          this.findings = details.findings || "";
          this.messages = details.messages || [];
          this.reviewDecision = details.review_decision || "";
          this.disclosureVersions = details.disclosure_versions || [];
        });
      }
    });
  }

  assign(): void {
    this.http.assignInvestigator({internaltip_id: this.internaltipId, investigator_id: this.investigatorId, reason: this.reason}).subscribe({
      next: result => { this.caseId = result.id; this.caseStatus = result.status; this.message = "Investigator assigned"; },
      error: () => this.message = "Unable to assign investigator"
    });
  }

  saveDisclosure(approved: boolean): void {
    this.http.saveInvestigationDisclosure(this.caseId, {summary: this.summary, content: this.content, attachment_ids: this.selectedAttachmentIds, approved}).subscribe({
      next: () => {
        this.caseSummary = this.summary;
        this.message = approved ? "Disclosure approved" : "Disclosure saved";
        this.http.receiverInvestigation(this.caseId).subscribe(details => {
          this.disclosureVersions = details.disclosure_versions || [];
        });
      },
      error: () => this.message = "Unable to save disclosure"
    });
  }

  toggleAttachment(id: string, event: Event): void {
    if ((event.target as HTMLInputElement).checked) {
      if (!this.selectedAttachmentIds.includes(id)) this.selectedAttachmentIds = [...this.selectedAttachmentIds, id];
    } else {
      this.selectedAttachmentIds = this.selectedAttachmentIds.filter(value => value !== id);
    }
  }

  reassign(): void {
    this.http.reassignInvestigator(this.caseId, {investigator_id: this.investigatorId, reason: this.reason}).subscribe({
      next: () => { this.caseStatus = "assigned"; this.message = "Investigator reassigned"; },
      error: () => this.message = "Unable to reassign investigator"
    });
  }

  review(action: string): void {
    this.http.reviewInvestigation(this.caseId, action, this.messageDraft).subscribe({
      next: result => {
        this.caseStatus = result.status;
        this.reviewDecision = result.review_decision;
        this.messageDraft = "";
        this.message = "Investigation review saved";
        this.http.receiverInvestigation(this.caseId).subscribe(details => this.messages = details.messages || []);
      },
      error: () => this.message = "Unable to review investigation"
    });
  }

  sendMessage(): void {
    this.http.sendReceiverInvestigationMessage(this.caseId, this.messageDraft).subscribe({
      next: () => {
        this.messageDraft = "";
        this.http.receiverInvestigation(this.caseId).subscribe(details => this.messages = details.messages || []);
      },
      error: () => this.message = "Unable to send internal message"
    });
  }
}
