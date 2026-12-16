import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useKeycloak } from "@react-keycloak/web";
import { toast } from "react-toastify";
import { CsvCell, downloadBlob, toCsv } from "../../utils/csv";
import { createZip } from "../../utils/zip";

// ---------------------------------------------------------------------------
// FROST access
// ---------------------------------------------------------------------------

type Params = Record<string, string | number>;

interface FrostPortResponse {
  success: boolean;
  PORT?: number;
  message?: string;
}

const PAGE_SIZE = 5000;
// Safety net so one report cannot exhaust the browser's memory.
export const MAX_REPORT_ROWS = 1_000_000;

export interface FrostApi {
  ready: boolean;
  /** Fetches every page of a FROST collection. Stops early once `cap` items are loaded. */
  getAll: (path: string, params?: Params, cap?: number) => Promise<any[]>;
}

export const useFrostApi = (): FrostApi => {
  const { keycloak } = useKeycloak();
  const [baseUrl, setBaseUrl] = useState<string | null>(null);

  useEffect(() => {
    const email =
      localStorage.getItem("selected_others") === "true"
        ? localStorage.getItem("user_email")
        : keycloak?.idTokenParsed?.preferred_username;
    const group_id = localStorage.getItem("group_id");
    if (!email || !group_id) {
      toast.error("User email and group ID are required.");
      return;
    }

    axios
      .post<FrostPortResponse>(
        `${process.env.REACT_APP_BACKEND_URL}/frost-server`,
        { user_email: email, group_id },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${keycloak?.token}`,
          },
          validateStatus: () => true,
        }
      )
      .then((res) => {
        const port = res.data?.PORT;
        if (res.status !== 200 || !port) {
          toast.error(res.data?.message || "Failed to fetch Frost Server port.");
          return;
        }
        const isDev = process.env.REACT_APP_IS_DEVELOPMENT === "true";
        setBaseUrl(
          isDev
            ? `${process.env.REACT_APP_BACKEND_URL_ROOT}:${port}/FROST-Server/v1.0`
            : `https://${port}-${process.env.REACT_APP_FROST_URL}/FROST-Server/v1.0`
        );
      })
      .catch((error) => {
        console.error("Error fetching Frost Server port:", error);
        toast.error("Could not reach the backend to get the Frost Server port.");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getAll = useCallback(
    async (path: string, params: Params = {}, cap = Infinity) => {
      if (!baseUrl) throw new Error("Frost Server is not ready yet.");
      const items: any[] = [];
      let skip = 0;
      // Paging with $skip rather than following @iot.nextLink, because the
      // nextLink may point at an internal host. nextLink's presence still
      // tells us reliably whether more pages exist, even if the server caps $top.
      while (items.length < cap) {
        const res = await axios.get(`${baseUrl}/${path}`, {
          params: { ...params, $top: PAGE_SIZE, $skip: skip },
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${keycloak?.token}`,
          },
        });
        const page: any[] = res.data?.value ?? [];
        items.push(...page);
        if (!res.data?.["@iot.nextLink"] || page.length === 0) break;
        skip += page.length;
      }
      return items;
    },
    [baseUrl, keycloak]
  );

  return useMemo(() => ({ ready: baseUrl !== null, getAll }), [baseUrl, getAll]);
};

// ---------------------------------------------------------------------------
// Report model
// ---------------------------------------------------------------------------

export interface DatastreamInfo {
  id: number;
  name: string;
  unit?: string;
  thing: { id: number; name: string };
  sensor: { id: number; name: string };
  observedProperty: { id: number; name: string };
}

/** Expand needed on every Datastreams request feeding a report. */
export const DATASTREAM_EXPAND = { $expand: "Thing,Sensor,ObservedProperty" };

export const toDatastreamInfo = (ds: any): DatastreamInfo => ({
  id: ds["@iot.id"],
  name: ds.name,
  unit: ds.unitOfMeasurement?.symbol || ds.unitOfMeasurement?.name || undefined,
  thing: { id: ds.Thing?.["@iot.id"], name: ds.Thing?.name ?? "Unknown device" },
  sensor: { id: ds.Sensor?.["@iot.id"], name: ds.Sensor?.name ?? "Unknown sensor" },
  observedProperty: {
    id: ds.ObservedProperty?.["@iot.id"],
    name: ds.ObservedProperty?.name ?? "Unknown property",
  },
});

export interface ReportRequest {
  datastreams: DatastreamInfo[];
  /** Used in file names, e.g. the device name or "orientation-vertical-system". */
  fileLabel: string;
  /** Metadata row 1 label, e.g. "Device" or "Device group". */
  devicesRowLabel: string;
  /** Metadata row 1 value. Omit to list the devices found in each file. */
  devicesRowValue?: string;
}

export interface Period {
  from: string; // yyyy-MM-dd, interpreted as UTC day
  to: string; // yyyy-MM-dd, inclusive
}

/** One observed property's part of a report: one table on screen, one CSV file. */
export interface ReportFile {
  name: string; // CSV file name
  observedProperty: string;
  metadata: [string, string][]; // the metadata rows written above the columns
  rows: CsvCell[][]; // in REPORT_COLUMNS order
}

export interface ReportData {
  base: string; // e.g. dev1_20260701-20260731, used for the ZIP name
  files: ReportFile[];
  totalRows: number;
}

export const REPORT_COLUMNS = [
  "Device ID",
  "Device Name",
  "Observed Property",
  "Timestamp",
  "Value",
];
export const METADATA_ROW_COUNT = 3;

export const slug = (value: string) =>
  value
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "report";

const compactDate = (isoDate: string) => isoDate.replace(/-/g, "");

const formatValue = (value: unknown) =>
  value !== null && typeof value === "object" ? JSON.stringify(value) : String(value ?? "");

// phenomenonTime may be an interval "start/end"; report the start.
const startTime = (phenomenonTime?: string) => (phenomenonTime || "").split("/")[0];

export const unique = <T,>(values: T[]) => values.filter((v, i) => values.indexOf(v) === i);

const listDevices = (datastreams: DatastreamInfo[]) => {
  const ids = unique(datastreams.map((d) => d.thing.id));
  const names = ids.map((id) => {
    const thing = datastreams.find((d) => d.thing.id === id)!.thing;
    return `${thing.name} (ID ${thing.id})`;
  });
  return `${ids.length} device${ids.length === 1 ? "" : "s"}: ${names.join(", ")}`;
};

/**
 * Fetches the observations of every datastream in the period and groups them
 * into one table per observed property. Used both to show the report on
 * screen and to build the downloaded files.
 */
export const collectReport = async (
  api: FrostApi,
  request: ReportRequest,
  period: Period,
  onProgress: (message: string, fraction: number) => void
): Promise<ReportData> => {
  const { datastreams } = request;
  const base = `${slug(request.fileLabel)}_${compactDate(period.from)}-${compactDate(period.to)}`;
  const filter =
    `phenomenonTime ge ${period.from}T00:00:00.000Z and ` +
    `phenomenonTime le ${period.to}T23:59:59.999Z`;

  // Group datastreams by observed property, ordered by property name.
  const propertyIds = unique(datastreams.map((d) => d.observedProperty.id));
  const groups = propertyIds
    .map((id) => datastreams.filter((d) => d.observedProperty.id === id))
    .sort((a, b) => a[0].observedProperty.name.localeCompare(b[0].observedProperty.name));

  const usedNames: string[] = [];
  const files: ReportFile[] = [];
  let totalRows = 0;
  let done = 0;

  for (const group of groups) {
    const property = group[0].observedProperty;
    const rows: CsvCell[][] = [];

    for (const ds of group) {
      onProgress(
        `Fetching ${property.name} from ${ds.thing.name} (${done + 1} of ${datastreams.length})`,
        done / datastreams.length
      );
      const observations = await api.getAll(
        `Datastreams(${ds.id})/Observations`,
        { $select: "phenomenonTime,result", $filter: filter, $orderby: "phenomenonTime asc" },
        MAX_REPORT_ROWS - totalRows + 1
      );
      totalRows += observations.length;
      if (totalRows > MAX_REPORT_ROWS) {
        throw new Error(
          `The report has more than ${MAX_REPORT_ROWS.toLocaleString()} observations. Choose a shorter period.`
        );
      }
      observations.forEach((o) =>
        rows.push([ds.thing.id, ds.thing.name, property.name, startTime(o.phenomenonTime), formatValue(o.result)])
      );
      done++;
    }

    const units = unique(group.map((d) => d.unit).filter((u): u is string => Boolean(u)));
    const metadata: [string, string][] = [
      [request.devicesRowLabel, request.devicesRowValue ?? listDevices(group)],
      ["Observed Property", units.length ? `${property.name} (${units.join(", ")})` : property.name],
      ["Period", `${period.from} to ${period.to} (UTC)`],
    ];

    let name = `${base}_${slug(property.name)}`;
    if (usedNames.indexOf(name) !== -1) name += `-${property.id}`; // same name, different property
    usedNames.push(name);

    files.push({ name: `${name}.csv`, observedProperty: property.name, metadata, rows });
  }

  return { base, files, totalRows };
};

/** Downloads the report: the CSV directly if there is one file, otherwise a ZIP. Returns the file name. */
export const downloadReport = (data: ReportData) => {
  const csv = (f: ReportFile) => toCsv([...f.metadata, REPORT_COLUMNS, ...f.rows]);
  if (data.files.length === 1) {
    const file = data.files[0];
    downloadBlob(new Blob([csv(file)], { type: "text/csv;charset=utf-8" }), file.name);
    return file.name;
  }
  const zipName = `${data.base}.zip`;
  downloadBlob(
    createZip(data.files.map((f) => ({ name: `${data.base}/${f.name}`, content: csv(f) }))),
    zipName
  );
  return zipName;
};
