import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import DataTable from "react-data-table-component";
import { CSVLink } from "react-csv";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import { useKeycloak } from "@react-keycloak/web";
import { ToastContainer, toast } from "react-toastify";
import { format } from "date-fns";
import Dashboard from "../../components/DashboardComponent";

interface ApiResponse {
  success: boolean;
  PORT?: number;
  message?: string;
  error_code?: number;
}

interface FrostEntity {
  "@iot.id": number;
  name: string;
  unitOfMeasurement?: { name?: string; symbol?: string };
}

interface ObservationRow {
  id: number;
  phenomenonTime: string;
  result: string;
  resultTime: string;
}

// FROST pages through results; fetch in chunks and stop at a hard cap so a
// very long date range cannot freeze the browser.
const PAGE_SIZE = 1000;
const MAX_ROWS = 10000;

const primaryButtonSx = {
  backgroundColor: "rgb(35, 48, 68)",
  "&:hover": { backgroundColor: "rgb(26, 36, 51)" },
};

const formatTime = (value?: string | null) => {
  if (!value) return "";
  // phenomenonTime can be an interval "start/end"; format both parts.
  return value
    .split("/")
    .map((part) => {
      const d = new Date(part);
      return isNaN(d.getTime()) ? part : format(d, "yyyy-MM-dd HH:mm:ss");
    })
    .join(" – ");
};

const formatResult = (value: unknown) =>
  value !== null && typeof value === "object"
    ? JSON.stringify(value)
    : String(value ?? "");

const SensorDataReport = () => {
  const { keycloak } = useKeycloak();
  const userInfo = keycloak?.idTokenParsed;
  const token = keycloak?.token;

  const [frostServerPort, setFrostServerPort] = useState<number | null>(null);
  const [sensors, setSensors] = useState<FrostEntity[]>([]);
  const [datastreams, setDatastreams] = useState<FrostEntity[]>([]);
  const [sensorId, setSensorId] = useState<number | "">("");
  const [datastreamId, setDatastreamId] = useState<number | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<ObservationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [generated, setGenerated] = useState(false);

  const frostBaseUrl = useMemo(() => {
    if (frostServerPort === null) return null;
    const isDev = process.env.REACT_APP_IS_DEVELOPMENT === "true";
    return isDev
      ? `${process.env.REACT_APP_BACKEND_URL_ROOT}:${frostServerPort}/FROST-Server/v1.0`
      : `https://${frostServerPort}-${process.env.REACT_APP_FROST_URL}/FROST-Server/v1.0`;
  }, [frostServerPort]);

  const frostGet = (path: string, params: Record<string, string | number>) =>
    axios.get(`${frostBaseUrl}/${path}`, {
      params,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

  // Follows $skip pagination until FROST returns a short page or the cap is hit.
  const fetchAll = async (
    path: string,
    params: Record<string, string | number>,
    cap: number
  ) => {
    const items: any[] = [];
    let skip = 0;
    while (items.length < cap) {
      const top = Math.min(PAGE_SIZE, cap - items.length);
      const res = await frostGet(path, { ...params, $top: top, $skip: skip });
      const page = res.data?.value ?? [];
      items.push(...page);
      if (page.length < top) return { items, more: false };
      skip += page.length;
    }
    return { items, more: true };
  };

  const fetchFrostPort = async () => {
    const email =
      localStorage.getItem("selected_others") === "true"
        ? localStorage.getItem("user_email")
        : userInfo?.preferred_username;
    const group_id = localStorage.getItem("group_id");

    if (!email || !group_id) {
      toast.error("User email and group ID are required.");
      return;
    }

    try {
      const response = await axios.post<ApiResponse>(
        `${process.env.REACT_APP_BACKEND_URL}/frost-server`,
        { user_email: email, group_id },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          validateStatus: () => true,
        }
      );
      if (response.status === 200 && response.data.PORT) {
        setFrostServerPort(response.data.PORT);
      } else {
        toast.error(response.data.message || "Failed to fetch Frost Server port.");
      }
    } catch (error) {
      console.error("Error fetching Frost Server port:", error);
      toast.error("An unexpected error occurred.");
    }
  };

  useEffect(() => {
    fetchFrostPort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load sensors once the FROST port is known.
  useEffect(() => {
    if (!frostBaseUrl) return;
    fetchAll(
      "Sensors",
      { $select: "@iot.id,name", $orderby: "name asc" },
      MAX_ROWS
    )
      .then(({ items }) => setSensors(items))
      .catch((error) => {
        console.error(error);
        toast.error("Error getting sensors");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frostBaseUrl]);

  // Load the datastreams of the selected sensor.
  useEffect(() => {
    setDatastreamId("");
    setDatastreams([]);
    setRows([]);
    setGenerated(false);
    if (!frostBaseUrl || sensorId === "") return;
    fetchAll(
      `Sensors(${sensorId})/Datastreams`,
      { $select: "@iot.id,name,unitOfMeasurement", $orderby: "name asc" },
      MAX_ROWS
    )
      .then(({ items }) => {
        setDatastreams(items);
        if (items.length === 1) setDatastreamId(items[0]["@iot.id"]);
      })
      .catch((error) => {
        console.error(error);
        toast.error("Error getting datastreams");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sensorId, frostBaseUrl]);

  const rangeInvalid = Boolean(from && to && new Date(from) > new Date(to));

  const generateReport = async () => {
    if (!frostBaseUrl || datastreamId === "") return;
    const filters: string[] = [];
    if (from) filters.push(`phenomenonTime ge ${new Date(from).toISOString()}`);
    if (to) filters.push(`phenomenonTime le ${new Date(to).toISOString()}`);

    const params: Record<string, string | number> = {
      $select: "@iot.id,phenomenonTime,result,resultTime",
      $orderby: "phenomenonTime desc",
    };
    if (filters.length) params.$filter = filters.join(" and ");

    setLoading(true);
    try {
      const { items, more } = await fetchAll(
        `Datastreams(${datastreamId})/Observations`,
        params,
        MAX_ROWS
      );
      setRows(
        items.map((o: any) => ({
          id: o["@iot.id"],
          phenomenonTime: formatTime(o.phenomenonTime),
          result: formatResult(o.result),
          resultTime: formatTime(o.resultTime),
        }))
      );
      setTruncated(more);
      setGenerated(true);
    } catch (error) {
      console.error(error);
      toast.error("Error getting observations");
    } finally {
      setLoading(false);
    }
  };

  const selectedSensor = sensors.find((s) => s["@iot.id"] === sensorId);
  const selectedDatastream = datastreams.find(
    (d) => d["@iot.id"] === datastreamId
  );
  const unit = selectedDatastream?.unitOfMeasurement?.symbol;

  const columns = [
    {
      name: "ID",
      selector: (row: ObservationRow) => row.id,
      sortable: true,
      width: "15%",
    },
    {
      name: "Phenomenon Time",
      selector: (row: ObservationRow) => row.phenomenonTime,
      sortable: true,
      width: "30%",
    },
    {
      name: unit ? `Result (${unit})` : "Result",
      selector: (row: ObservationRow) => row.result,
      sortable: true,
      width: "25%",
    },
    {
      name: "Result Time",
      selector: (row: ObservationRow) => row.resultTime,
      sortable: true,
      width: "30%",
    },
  ];

  const csvHeaders = [
    { label: "Observation ID", key: "id" },
    { label: "Phenomenon Time", key: "phenomenonTime" },
    { label: unit ? `Result (${unit})` : "Result", key: "result" },
    { label: "Result Time", key: "resultTime" },
  ];

  const csvFileName = `sensor_${sensorId}_datastream_${datastreamId}_${format(
    new Date(),
    "yyyyMMdd_HHmmss"
  )}.csv`;

  return (
    <Dashboard>
      <ToastContainer position="bottom-right" autoClose={5000} theme="dark" />

      <Typography variant="h4" gutterBottom>
        Sensor Data
      </Typography>

      <Paper sx={{ p: 2, mb: 2 }}>
        <Box display="flex" flexWrap="wrap" gap={2} alignItems="center">
          <FormControl size="small" sx={{ minWidth: 220 }}>
            <InputLabel id="sensor-label">Sensor</InputLabel>
            <Select
              labelId="sensor-label"
              label="Sensor"
              value={sensorId}
              onChange={(e) => setSensorId(e.target.value as number)}
            >
              {sensors.map((s) => (
                <MenuItem key={s["@iot.id"]} value={s["@iot.id"]}>
                  {s.name} (#{s["@iot.id"]})
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl
            size="small"
            sx={{ minWidth: 220 }}
            disabled={sensorId === "" || datastreams.length === 0}
          >
            <InputLabel id="datastream-label">Datastream</InputLabel>
            <Select
              labelId="datastream-label"
              label="Datastream"
              value={datastreamId}
              onChange={(e) => {
                setDatastreamId(e.target.value as number);
                setGenerated(false);
                setRows([]);
              }}
            >
              {datastreams.map((d) => (
                <MenuItem key={d["@iot.id"]} value={d["@iot.id"]}>
                  {d.name} (#{d["@iot.id"]})
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            size="small"
            label="From"
            type="datetime-local"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            size="small"
            label="To"
            type="datetime-local"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            InputLabelProps={{ shrink: true }}
            error={rangeInvalid}
            helperText={rangeInvalid ? "Must be after From" : undefined}
          />

          <Button
            variant="contained"
            sx={primaryButtonSx}
            disabled={datastreamId === "" || rangeInvalid || loading}
            onClick={generateReport}
          >
            {loading ? <CircularProgress size={20} color="inherit" /> : "Generate"}
          </Button>

          {rows.length > 0 && (
            <CSVLink
              data={rows}
              headers={csvHeaders}
              filename={csvFileName}
              style={{ textDecoration: "none" }}
            >
              <Button variant="outlined">Export CSV</Button>
            </CSVLink>
          )}
        </Box>

        {sensorId !== "" && datastreams.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            This sensor has no datastreams.
          </Typography>
        )}
      </Paper>

      {truncated && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Showing the latest {MAX_ROWS.toLocaleString()} observations only.
          Narrow the date range to see older data.
        </Alert>
      )}

      {generated && (
        <DataTable
          title={
            selectedSensor && selectedDatastream
              ? `${selectedSensor.name} — ${selectedDatastream.name} (${rows.length} observations)`
              : "Observations"
          }
          columns={columns}
          data={rows}
          pagination
          paginationPerPage={10}
          paginationRowsPerPageOptions={[10, 25, 50, 100]}
          noDataComponent="No observations in the selected range."
        />
      )}
    </Dashboard>
  );
};

export default SensorDataReport;
