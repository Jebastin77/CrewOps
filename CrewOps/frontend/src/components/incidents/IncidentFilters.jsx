export const EMPTY_FILTERS = Object.freeze({ status: "", severity: "", environment: "", service: "", search: "" });

export default function IncidentFilters({ values, onChange, onClear }) {
  return (
    <div className="filters" role="search">
      <label>
        <span>Status</span>
        <select value={values.status} onChange={(e) => onChange("status", e.target.value)}>
          <option value="">All statuses</option>
          <option value="OPEN">Open</option>
          <option value="INVESTIGATING">Investigating</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </label>
      <label>
        <span>Severity</span>
        <select value={values.severity} onChange={(e) => onChange("severity", e.target.value)}>
          <option value="">All severities</option>
          <option value="SEV1">SEV1</option>
          <option value="SEV2">SEV2</option>
          <option value="SEV3">SEV3</option>
        </select>
      </label>
      <label>
        <span>Environment</span>
        <select value={values.environment} onChange={(e) => onChange("environment", e.target.value)}>
          <option value="">All environments</option>
          <option value="prod">prod</option>
          <option value="staging">staging</option>
          <option value="dev">dev</option>
        </select>
      </label>
      <label>
        <span>Service</span>
        <input type="text" placeholder="e.g. payment-service" value={values.service} maxLength={100} onChange={(e) => onChange("service", e.target.value)} />
      </label>
      <label className="filters-search">
        <span>Search title</span>
        <input type="search" placeholder="Search incidents" value={values.search} maxLength={100} onChange={(e) => onChange("search", e.target.value)} />
      </label>
      <button type="button" className="btn btn-ghost" onClick={onClear}>
        Clear filters
      </button>
    </div>
  );
}
