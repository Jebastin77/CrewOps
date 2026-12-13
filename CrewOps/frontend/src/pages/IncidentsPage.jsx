import { useMemo, useState } from "react";
import { useIncidents } from "../hooks/useIncidents.js";
import { useDebouncedValue } from "../hooks/useDebouncedValue.js";
import IncidentFilters, { EMPTY_FILTERS } from "../components/incidents/IncidentFilters.jsx";
import IncidentTable from "../components/incidents/IncidentTable.jsx";
import Button from "../components/common/Button.jsx";

const PAGE_SIZE = 10;

export default function IncidentsPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [sortOrder, setSortOrder] = useState("desc");
  const debouncedService = useDebouncedValue(filters.service);
  const debouncedSearch = useDebouncedValue(filters.search);

  const queryParams = useMemo(() => {
    const params = {
      status: filters.status,
      severity: filters.severity,
      environment: filters.environment,
      service: debouncedService.trim(),
      search: debouncedSearch.trim(),
      sortBy: "lastSeenAt",
      sortOrder,
      page,
      limit: PAGE_SIZE,
    };
    return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== ""));
  }, [filters.status, filters.severity, filters.environment, debouncedService, debouncedSearch, sortOrder, page]);

  const incidents = useIncidents(queryParams);
  const totalPages = incidents.pagination?.totalPages || 1;

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPage(1);
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h2>Incidents</h2>
          <p className="muted">Search, filter and manage operational incidents.</p>
        </div>
        <label className="sort-control">
          <span>Sort by last seen</span>
          <select value={sortOrder} onChange={(event) => { setSortOrder(event.target.value); setPage(1); }}>
            <option value="desc">Newest first</option>
            <option value="asc">Oldest first</option>
          </select>
        </label>
      </header>

      <section className="panel">
        <IncidentFilters
          values={filters}
          onChange={handleFilterChange}
          onClear={() => { setFilters(EMPTY_FILTERS); setPage(1); }}
        />
        <IncidentTable
          incidents={incidents.incidents}
          loading={incidents.loading}
          error={incidents.error}
          onRetry={incidents.refresh}
        />
        {incidents.pagination && incidents.pagination.total > 0 && (
          <nav className="pagination" aria-label="Incident pages">
            <Button variant="ghost" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</Button>
            <span className="muted">Page {page} of {totalPages} · {incidents.pagination.total} incidents</span>
            <Button variant="ghost" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>Next</Button>
          </nav>
        )}
      </section>
    </div>
  );
}
