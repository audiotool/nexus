import { createAudiotoolClient } from "@audiotool/nexus"
import { throw_ } from "@audiotool/nexus/utils"

const log = (message: string) => {
  console.debug(message)
  const p = document.createElement("p")
  p.textContent = message
  document.body.appendChild(p)
}

const client = await createAudiotoolClient({
  auth: import.meta.env.AT_PAT ?? throw_("AT_PAT is not set"),
})

log("creating project...")
const response = await client.projects.createProject({
  project: { displayName: "Test - remove" },
})
if (response instanceof Error) {
  throw response
}
const projectName = response.project?.name ?? throw_("couldn't find project")

log("opening project...")
const nexus = await client.open(projectName)

nexus.events.onCreate("tonematrix", () => {
  log("tonematrix created")
})

await nexus.start()

await nexus.modify((t) => {
  t.create("tonematrix", {})
})

await nexus.stop()

log("deleting project...")
const deleted = await client.projects.deleteProject({ name: projectName })
if (deleted instanceof Error) {
  throw deleted
}
log("all fine and dandy!")
