// Renders a volunteer-hours certificate as a self-contained A4 page.
// The Profile page shows it in an in-app preview with a Print / Save as PDF button.

export interface CertificateData {
  volunteerName: string;
  collegeName?: string | null;
  certificateNumber: string;
  totalHours: number;
  eventsCompleted: number;
  issuedDate: string; // YYYY-MM-DD
  verifiedVolunteer: boolean;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function certificateHtml(d: CertificateData): string {
  const issued = new Date(`${d.issuedDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const name = escapeHtml(d.volunteerName);
  const college = d.collegeName ? `<p class="college">${escapeHtml(d.collegeName)}</p>` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Certificate ${escapeHtml(d.certificateNumber)}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Georgia, 'Times New Roman', serif; color: #0f172a; background: #f1f5f9; }
  .page { width: 297mm; height: 210mm; margin: 0 auto; padding: 14mm; background: #fff; }
  .frame { height: 100%; border: 3px solid #1d4ed8; outline: 1px solid #93c5fd; outline-offset: -10px; padding: 16mm 20mm; text-align: center; display: flex; flex-direction: column; justify-content: space-between; }
  .brand { font-family: Arial, sans-serif; letter-spacing: .3em; font-size: 12px; color: #1d4ed8; font-weight: 700; }
  h1 { font-size: 40px; margin: 6mm 0 2mm; letter-spacing: .04em; }
  .sub { font-size: 16px; color: #475569; }
  .name { font-size: 34px; font-style: italic; margin: 6mm 0 1mm; border-bottom: 1px solid #cbd5e1; display: inline-block; padding: 0 12mm 2mm; }
  .college { margin: 0; color: #475569; font-size: 15px; }
  .body { font-size: 17px; line-height: 1.6; max-width: 190mm; margin: 6mm auto 0; }
  .stats { display: flex; justify-content: center; gap: 18mm; margin-top: 6mm; font-family: Arial, sans-serif; }
  .stat b { display: block; font-size: 28px; color: #1d4ed8; }
  .stat span { font-size: 11px; letter-spacing: .15em; color: #64748b; text-transform: uppercase; }
  .foot { display: flex; justify-content: space-between; align-items: flex-end; font-family: Arial, sans-serif; font-size: 12px; color: #475569; text-align: left; }
  .verified { color: #047857; font-weight: 700; }
  body { overflow: hidden; }
  @media print { body { background: #fff; zoom: 1 !important; } .page { margin: 0; } }
</style></head>
<body><div class="page"><div class="frame">
  <div>
    <div class="brand">VOLUNTEERCONNECT</div>
    <h1>Certificate of Volunteering</h1>
    <div class="sub">This certifies that</div>
    <div class="name">${name}</div>
    ${college}
    <p class="body">has contributed their time and skills to community service through VolunteerConnect.
    Hours are recorded from event check-in and check-out and verified by the organising coordinators.</p>
    <div class="stats">
      <div class="stat"><b>${d.totalHours}</b><span>Verified hours</span></div>
      <div class="stat"><b>${d.eventsCompleted}</b><span>Events completed</span></div>
    </div>
  </div>
  <div class="foot">
    <div>Certificate no. <b>${escapeHtml(d.certificateNumber)}</b><br>Issued ${issued}</div>
    <div>${d.verifiedVolunteer ? '<span class="verified">&#10003; Identity verified by VolunteerConnect admin</span>' : ''}</div>
  </div>
</div></div>
</body></html>`;
}
