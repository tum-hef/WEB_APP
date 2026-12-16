import { ReactNode, useState } from "react";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import DataTable from "react-data-table-component";
import { ToastContainer, toast } from "react-toastify";
import { format, subDays } from "date-fns";
import Dashboard from "../../components/DashboardComponent";
import { CsvCell } from "../../utils/csv";
import {
  FrostApi,
  METADATA_ROW_COUNT,
  REPORT_COLUMNS,
  ReportData,
  ReportRequest,
  collectReport,
  downloadReport,
} from "./reportUtils";

const primaryButtonSx = {
  backgroundColor: "rgb(35, 48, 68)",
  "&:hover": { backgroundColor: "rgb(26, 36, 51)" },
};

const tableColumns = REPORT_COLUMNS.map((name, index) => ({
  name,
  selector: (row: CsvCell[]) => (row[index] ?? "") as string | number,
  sortable: true,
  wrap: true,
}));

interface ReportPageProps {
  title: string;
  description: string;
  api: FrostApi;
  /** Whether the page-specific selection is complete. */
  canGenerate: boolean;
  /** Changes whenever the page-specific selection changes; used to reuse a shown report for download. */
  selectionKey: string;
  /** Resolves the selection into datastreams and labels for the files. */
  buildRequest: () => Promise<ReportRequest>;
  children: ReactNode;
}

const ReportPage = ({
  title,
  description,
  api,
  canGenerate,
  selectionKey,
  buildRequest,
  children,
}: ReportPageProps) => {
  const today = new Date();
  const [from, setFrom] = useState(format(subDays(today, 30), "yyyy-MM-dd"));
  const [to, setTo] = useState(format(today, "yyyy-MM-dd"));
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ message: string; fraction: number } | null>(null);
  // The report currently shown on screen, with the selection it was built from.
  const [shown, setShown] = useState<{ key: string; data: ReportData } | null>(null);
  const [downloaded, setDownloaded] = useState<string | null>(null);

  const periodInvalid = !from || !to || from > to;
  const currentKey = `${selectionKey}|${from}|${to}`;
  const shownIsCurrent = shown !== null && shown.key === currentKey;

  const collect = async (): Promise<ReportData | null> => {
    setProgress({ message: "Finding datastreams", fraction: 0 });
    const request = await buildRequest();
    if (request.datastreams.length === 0) {
      toast.warning("The selection has no datastreams.");
      return null;
    }
    const data = await collectReport(api, request, { from, to }, (message, fraction) =>
      setProgress({ message, fraction })
    );
    if (data.totalRows === 0) toast.warning("No observations in the selected period.");
    return data;
  };

  const run = async (action: "show" | "download") => {
    setRunning(true);
    setDownloaded(null);
    try {
      let data = shownIsCurrent ? shown!.data : null;
      if (!data) {
        data = await collect();
        if (!data) return;
      }
      if (action === "show") {
        setShown({ key: currentKey, data });
      } else if (data.totalRows > 0) {
        setDownloaded(downloadReport(data));
      }
    } catch (error: any) {
      console.error(error);
      toast.error(error?.message || "Generating the report failed.");
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  const disabled = !api.ready || !canGenerate || periodInvalid || running;

  return (
    <Dashboard>
      <ToastContainer position="bottom-right" autoClose={5000} theme="dark" />

      <Typography variant="h4" gutterBottom>
        {title}
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
        {description}
      </Typography>

      <Paper sx={{ p: 2, mb: 2 }}>
        {children}

        <Box display="flex" flexWrap="wrap" gap={2} alignItems="flex-start" sx={{ mt: 2 }}>
          <TextField
            size="small"
            label="From (UTC)"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            size="small"
            label="To (UTC)"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            InputLabelProps={{ shrink: true }}
            error={Boolean(from && to && from > to)}
            helperText={from && to && from > to ? "Must not be before From" : undefined}
          />
          <Button
            variant="contained"
            sx={primaryButtonSx}
            disabled={disabled}
            onClick={() => run("show")}
          >
            Generate report
          </Button>
          <Button variant="outlined" disabled={disabled} onClick={() => run("download")}>
            Download
          </Button>
        </Box>

        {progress && (
          <Box sx={{ mt: 2 }}>
            <LinearProgress variant="determinate" value={progress.fraction * 100} />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {progress.message}…
            </Typography>
          </Box>
        )}
      </Paper>

      {downloaded && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Downloaded <strong>{downloaded}</strong>.
        </Alert>
      )}

      {shown && !shownIsCurrent && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          The selection or period has changed since this report was generated. Click{" "}
          <strong>Generate report</strong> to update it.
        </Alert>
      )}

      {shown && shown.data.totalRows > 0 && (
        <Box sx={{ mb: 2 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>
            {shown.data.totalRows.toLocaleString()} observations in {shown.data.files.length}{" "}
            {shown.data.files.length === 1 ? "table" : "tables"}
          </Typography>
          {shown.data.files.map((file) => (
            <Paper key={file.name} sx={{ mb: 2, p: 2 }}>
              <Typography variant="subtitle1" fontWeight="bold">
                {file.observedProperty}
              </Typography>
              <Box component="dl" sx={{ m: 0, mb: 1, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 2 }}>
                {file.metadata.map(([label, value]) => (
                  <Box key={label} sx={{ display: "contents" }}>
                    <Typography component="dt" variant="body2" color="text.secondary">
                      {label}
                    </Typography>
                    <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                      {value}
                    </Typography>
                  </Box>
                ))}
                <Typography component="dt" variant="body2" color="text.secondary">
                  File
                </Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                  {file.name} ({file.rows.length.toLocaleString()} rows)
                </Typography>
              </Box>
              <DataTable
                columns={tableColumns}
                data={file.rows}
                dense
                pagination
                paginationPerPage={10}
                paginationRowsPerPageOptions={[10, 25, 50, 100]}
                noDataComponent="No observations for this property in the selected period."
              />
            </Paper>
          ))}
        </Box>
      )}

      <Alert severity="info">
        <strong>File format.</strong> Each observed property is saved as its own CSV file; when a
        report covers more than one, the files are downloaded together as a ZIP. Every CSV starts
        with <strong>{METADATA_ROW_COUNT} metadata rows</strong> (devices, observed property,
        period), followed by the column header row ({REPORT_COLUMNS.join(", ")}). Skip the first{" "}
        {METADATA_ROW_COUNT} rows when importing the file into other tools. Timestamps are in UTC.
      </Alert>
    </Dashboard>
  );
};

export default ReportPage;
