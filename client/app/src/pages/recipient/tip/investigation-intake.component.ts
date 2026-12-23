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
          <fieldset class="mb-2 mt-3">
            <legend class="form-label">{{ 'Approved attachments' | translate }}</legend>
            @for (file of attachmentCandidates; track file.id) {
              <label class="form-check d-block"><input class="form-check-input" type="checkbox" [value]="file.id" [checked]="selectedAttachmentIds.includes(file.id)" (change)="toggleAttachment(file.id, $event)"> {{ file.name }}</label>
            }
          </fieldset>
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
      next: () => { this.caseSummary = this.summary; this.message = approved ? "Disclosure approved" : "Disclosure saved"; },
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
}
