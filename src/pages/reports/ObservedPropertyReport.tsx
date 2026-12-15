import { useEffect, useState } from "react";
import { Autocomplete, Checkbox, TextField } from "@mui/material";
import { toast } from "react-toastify";
import ReportPage from "./ReportPage";
import {
  DATASTREAM_EXPAND,
  DatastreamInfo,
  toDatastreamInfo,
  useFrostApi,
} from "./reportUtils";

interface ObservedProperty {
  "@iot.id": number;
  name: string;
}

const ObservedPropertyReport = () => {
  const api = useFrostApi();
  const [properties, setProperties] = useState<ObservedProperty[]>([]);
  const [selected, setSelected] = useState<ObservedProperty[]>([]);

  useEffect(() => {
    if (!api.ready) return;
    api
      .getAll("ObservedProperties", { $orderby: "name asc" })
      .then(setProperties)
      .catch((error) => {
        console.error(error);
        toast.error("Error getting observed properties");
      });
  }, [api]);

  const buildRequest = async () => {
    let datastreams: DatastreamInfo[] = [];
    for (const p of selected) {
      const res = await api.getAll(
        `ObservedProperties(${p["@iot.id"]})/Datastreams`,
        DATASTREAM_EXPAND
      );
      datastreams = datastreams.concat(res.map(toDatastreamInfo));
    }
    return {
      datastreams,
      fileLabel: "all-devices",
      devicesRowLabel: "Devices",
      // devicesRowValue omitted: each file lists the devices it contains.
    };
  };

  return (
    <ReportPage
      title="Report by Observed Property"
      description="Show or download the observations of every device for the selected observed properties: one CSV per property, covering all devices."
      api={api}
      canGenerate={selected.length > 0}
      selectionKey={selected.map((p) => p["@iot.id"]).join(",")}
      buildRequest={buildRequest}
    >
      <Autocomplete
        multiple
        disableCloseOnSelect
        size="small"
        sx={{ maxWidth: 640 }}
        options={properties}
        value={selected}
        onChange={(_, value) => setSelected(value)}
        getOptionLabel={(p) => p.name}
        isOptionEqualToValue={(a, b) => a["@iot.id"] === b["@iot.id"]}
        loading={!api.ready}
        renderOption={(props, option, { selected: checked }) => (
          <li {...props} key={option["@iot.id"]}>
            <Checkbox size="small" checked={checked} sx={{ mr: 1 }} />
            {option.name}
          </li>
        )}
        renderInput={(params) => <TextField {...params} label="Observed properties" />}
      />
    </ReportPage>
  );
};

export default ObservedPropertyReport;
