// Test fixture: debug leftovers
function processData(data) {
  console.log("processing data:", data);
  console.debug("debug info");
  debugger;
  alert("test");

  // TODO: remove this before production
  // FIXME: this is broken
  // HACK: workaround for now
  // XXX: needs review

  return data;
}
