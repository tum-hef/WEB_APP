import { useEffect, useMemo, useState } from "react";
import { Box, Chip, FormControl, InputLabel, MenuItem, Select, Typography } from "@mui/material";
import { toast } from "react-toastify";
import ReportPage from "./ReportPage";
import {
  DATASTREAM_EXPAND,
  DatastreamInfo,
  toDatastreamInfo,
  useFrostApi,
} from "./reportUtils";

interface Thing {
  "@iot.id": number;
  name: string;
  properties?: Record<string, unknown> | null;
}

// Custom property values can be any JSON; compare them as strings.
const valueToString = (value: unknown) =>
  value !== null && typeof value === "object" ? JSON.stringify(value) : String(value);

const hasProperties = (t: Thing) =>
  t.properties !== null && typeof t.properties === "object" && Object.keys(t.properties).length > 0;

const DeviceGroupReport = () => {
  const api = useFrostApi();
  const [things, setThings] = useState<Thing[]>([]);
  const [propertyKey, setPropertyKey] = useState("");
  const [propertyValue, setPropertyValue] = useState("");

  useEffect(() => {
    if (!api.ready) return;
    api
      .getAll("Things", { $orderby: "name asc" })
      .then(setThings)
      .catch((error) => {
        console.error(error);
        toast.error("Error getting devices");
      });
  }, [api]);

  // Not every Thing has custom properties; only those that do are offered.
  const thingsWithProperties = useMemo(() => things.filter(hasProperties), [things]);

  const keys = useMemo(() => {
    const all: string[] = [];
    thingsWithProperties.forEach((t) =>
      Object.keys(t.properties!).forEach((k) => {
        if (all.indexOf(k) === -1) all.push(k);
      })
    );
    return all.sort((a, b) => a.localeCompare(b));
  }, [thingsWithProperties]);

  const values = useMemo(() => {
    const all: string[] = [];
    thingsWithProperties.forEach((t) => {
      if (!propertyKey || !(propertyKey in t.properties!)) return;
      const v = valueToString(t.properties![propertyKey]);
      if (all.indexOf(v) === -1) all.push(v);
    });
    return all.sort((a, b) => a.localeCompare(b));
  }, [thingsWithProperties, propertyKey]);

  const matching = useMemo(
    () =>
      thingsWithProperties.filter(
        (t) =>
          propertyKey &&
          propertyKey in t.properties! &&
          valueToString(t.properties![propertyKey]) === propertyValue
      ),
    [thingsWithProperties, propertyKey, propertyValue]
  );

  const buildRequest = async () => {
    let datastreams: DatastreamInfo[] = [];
    for (const t of matching) {
      const res = await api.getAll(`Things(${t["@iot.id"]})/Datastreams`, DATASTREAM_EXPAND);
      datastreams = datastreams.concat(res.map(toDatastreamInfo));
    }
    const names = matching.map((t) => `${t.name} (ID ${t["@iot.id"]})`).join(", ");
    return {
      datastreams,
      fileLabel: `${propertyKey}-${propertyValue}`,
      devicesRowLabel: "Device group",
      devicesRowValue: `${propertyKey} = ${propertyValue} (${matching.length} device${
        matching.length === 1 ? "" : "s"
      }: ${names})`,
    };
  };

  return (
    <ReportPage
      title="Report by Device Group"
      description="Show or download all datastreams of the devices that share a custom property value, one CSV per observed property."
      api={api}
      canGenerate={matching.length > 0}
      selectionKey={`${propertyKey}=${propertyValue}`}
      buildRequest={buildRequest}
    >
      <Box display="flex" flexWrap="wrap" gap={2} alignItems="center">
        <FormControl size="small" sx={{ minWidth: 260 }} disabled={keys.length === 0}>
          <InputLabel id="custom-property-label">Custom Property</InputLabel>
          <Select
            labelId="custom-property-label"
            label="Custom Property"
            value={propertyKey}
            onChange={(e) => {
              setPropertyKey(e.target.value);
              setPropertyValue("");
            }}
          >
            {keys.map((k) => (
              <MenuItem key={k} value={k}>
                {k}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <Typography variant="h5" component="span">
          =
        </Typography>

        <FormControl size="small" sx={{ minWidth: 260 }} disabled={!propertyKey}>
          <InputLabel id="unique-values-label">Unique Values</InputLabel>
          <Select
            labelId="unique-values-label"
            label="Unique Values"
            value={propertyValue}
            onChange={(e) => setPropertyValue(e.target.value)}
          >
            {values.map((v) => (
              <MenuItem key={v} value={v}>
                {v}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        {api.ready && things.length > 0
          ? `${thingsWithProperties.length} of ${things.length} devices have custom properties. Devices without the selected property are not included.`
          : "Loading devices…"}
      </Typography>

      {matching.length > 0 && (
        <Box sx={{ mt: 1.5 }}>
          <Typography variant="body2" sx={{ mb: 0.5 }}>
            Matching devices ({matching.length}):
          </Typography>
          <Box display="flex" flexWrap="wrap" gap={1}>
            {matching.map((t) => (
              <Chip key={t["@iot.id"]} size="small" label={t.name} />
            ))}
          </Box>
        </Box>
      )}
    </ReportPage>
  );
};

export default DeviceGroupReport;
