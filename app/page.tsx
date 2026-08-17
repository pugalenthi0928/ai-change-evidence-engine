import { PassportWorkspace } from "./components/passport-workspace";
import { evaluatePassport } from "./lib/evidence/evaluate";
import { representativePassport } from "./lib/evidence/sample";

export default function Home() {
  return (
    <PassportWorkspace
      passport={representativePassport}
      evaluation={evaluatePassport(representativePassport)}
    />
  );
}
