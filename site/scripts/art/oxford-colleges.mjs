// Draws Oxford's colleges: node site/scripts/art/oxford-colleges.mjs places/gb/oxford, with the names of some at the end to do only those.
// The laser scan gives every roof, wall height, chimney and dormer. What the windows and parapets look like is known for each range, but their exact sizes are typical ones.
import { M, tower } from "./college-kit.mjs";
import { LEADED, OLD, SLATE, boxOf, run } from "./oxford.mjs";

const tudor = { kind: "tudor", doors: 4 }, old = { ...tudor, ...OLD }, hall = { kind: "hall", ...LEADED }, chapel = { kind: "chapel", ...LEADED }, georgian = { kind: "georgian", doors: 5, ...SLATE }, jacobean = { kind: "jacobean", doors: 4 }, victorian = { kind: "victorian", doors: 5, ...SLATE };
const NOTES = "Heights, roofs, chimneys and dormers are from the Environment Agency's laser scan of early 2023, and the walls stand on OpenStreetMap's outlines. The windows, battlements and other details under about a meter are typical of their time, not measured.";
const college = (o) => ({ notes: NOTES, ...o });

const LIST = {
  brasenose: college({ building: "w227672554", name: "Brasenose College", parts: [
    [old, ["w227672554", "w301653290", "w301653291", "w301653292", "w301653293", "w301653294", "w301653295", "w301661560", "w301661558", "w297710660", "w293724016", "w297710658", "w297710659"]], [old, ["w297710656"]], [hall, ["w297710647"]], [chapel, ["w60929921"]],
    [tudor, ["w297710648", "w297710655", "w297710650", "w297710652", "w297710653", "w297710654", "w301661546", "w301661548", "w301661550", "w301661556", "w301661553"]]] }),
  university: college({ building: "w297760074", name: "University College", parts: [
    [tudor, ["w297760074", "w297525315", "w297525320", "w297525321", "w297525322", "w297525323", "w297525324", "w297525325", "w297525327", "w297525328", "w297525330", "w297525317", "w297525318", "w297914365", "w297525308"]], [chapel, ["w112557741"]], [hall, ["w297525287"]], [tudor, ["w66454360"]], [{ ...chapel, pinnacle: false }, ["w297525329"]], [jacobean, ["w66454376"]]] }),
  queens: college({ building: "w27151764", name: "The Queen's College", parts: [
    [{ ...georgian, top: "cornice" }, ["w27151764"]], [georgian, ["w27151079"]], [{ ...georgian, windows: "sash", floors: 1 }, ["w27042203", "w27151753", "w89415136"]], [georgian, ["w27042135"]]] }),
  allsouls: college({ building: "w301650424", name: "All Souls College", parts: [
    [old, ["w301650424", "w301650425", "w301650426", "w301650427", "w301650411", "w301650413", "w301774452"]], [chapel, ["w228850334"]], [hall, ["w301650409"]], [old, ["w301650410", "w301771913", "w301650429", "w301650416", "w301650419", "w301650428"]], [{ ...chapel, buttress: 0.5 }, ["w62118518"]], [old, ["w301650422", "w301650423"]], [georgian, ["w301650431"]]], also: ["w227773847", "w301650408"] }),
  lincoln: college({ building: "w301653289", name: "Lincoln College", parts: [
    [old, ["w301653289", "w301653287", "w301661538", "w301661562", "w301661566", "w301661567"]], [hall, ["w301661540"]], [chapel, ["w301653288"]], [tudor, ["w301661568", "w301661565", "w301661564"]]] }),
  exeter: college({ building: "w227761181", name: "Exeter College", parts: [
    [tudor, ["w227761181", "w301630468", "w301630469", "w301630470", "w301630471", "w301630472", "w301630473", "w301630474", "w301630475", "w301630476", "w301630477", "w301630478", "w301630465", "w301630466", "w301630467", "w1418427621"]], [hall, ["w227762234"]], [jacobean, ["w301630464"]]] }),
  jesus: college({ building: "w227803491", name: "Jesus College", parts: [
    [tudor, ["w227803491", "w301448600", "w301448601", "w301448602", "w301448603", "w301448604", "w301448605", "w301448606", "w301448607", "w301448608", "w301448613", "w301448614", "w301448615", "w301448616", "w301448617", "w301448619", "w294960705"]], [hall, ["w301448598"]], [chapel, ["w191369421"]], [jacobean, ["w301448609", "w301448599", "w301448610"]]] }),
  hertford: college({ building: "w301468878", name: "Hertford College", parts: [
    [georgian, ["w301468877", "w301468878", "w301468879", "w301468880", "w228464753", "w301468860", "w301468881"]], [chapel, ["w62333107"]], [{ ...jacobean }, ["w301468869", "w301468870", "w301468872", "w301468873", "w301468874", "w301468875", "w301468876", "w301468882"]]] }),
  newcollege: college({ building: "r3961794", name: "New College", parts: [
    [old, ["r3961794"]], [{ ...chapel, ...OLD }, ["w23762392"]], [{ ...hall, ...OLD }, ["w23950697", "w297867730"]], [old, ["w23950708"]], [old, ["w23762346", "w1040542244", "w1040542243"]], [{ kind: "cloister", ...OLD }, ["r11267"]], [old, ["w62091707", "w126369411", "w126369483"]]], also: ["w126369404"] }),
  newcollege2: college({ building: "w126369479", name: "New College, Holywell Buildings", parts: [[victorian, ["w126369479"]], [victorian, ["w228200461"]]] }),
  magdalen: college({ building: "r182657", name: "Magdalen College", parts: [
    [old, ["r182657"]], [{ ...chapel, ...OLD }, ["w38255267"]], [{ ...hall, ...OLD }, ["w77881439"]], [old, ["w77881412"]], [old, ["w77881383"]], [tudor, ["w77881421", "w77881303"]], [old, ["w77881410", "w297913636", "w77881309", "w77881425", "w77881441"]], [tudor, ["w77881448", "r12631161"]]] }),
  magdalen2: college({ building: "w38255269", name: "Magdalen College New Building", parts: [[{ ...georgian, arcade: true }, ["w38255269"]]] }),
  merton: college({ building: "w301498998", name: "Merton College", parts: [
    [old, ["w301498998", "w301498993", "w301498994", "w301498995", "w95664347", "w301498996", "w301498992"]], [{ ...hall, ...OLD }, ["w39607373"]], [old, ["w301498999", "w301499000", "w301499001", "w39606975", "w228196820"]], [{ ...jacobean, ...OLD }, ["w301498988", "w301498989", "w301498990", "w301498991", "w301499011", "w301498997"]], [jacobean, ["w301499006", "w301499007", "w301499008", "w301499009", "w301499010"]]] }),
  corpus: college({ building: "w227757604", name: "Corpus Christi College", parts: [
    [old, ["w227757604", "w300514938", "w300514939", "w300514940", "w300514941", "w300514942", "w300514943", "w300514944", "w300514945", "w300514946"]], [hall, ["w300514927"]], [chapel, ["w300514925"]], [old, ["w300514948", "w300514931", "w112571408", "w112571398"]], [georgian, ["w112571404"]]] }),
  oriel: college({ building: "w228217135", name: "Oriel College", parts: [
    [jacobean, ["w228217135", "w297378806", "w297378807", "w297875358", "w297875359", "w297875833", "w297378808", "w297378805", "w297378801", "w297378809"]], [hall, ["w297378802"]], [chapel, ["w62375721"]], [georgian, ["w62124682"]], [jacobean, ["w297378803", "w62123776", "w62124680", "w297876284"]], [{ ...jacobean, floors: 4 }, ["w62124679"]]] }),
  christchurch: college({ building: "w24077527", name: "Christ Church", parts: [
    [{ ...tudor, top: "parapet" }, ["w24077527"]], [{ ...tudor, top: "parapet" }, ["w24075773", "w359897757", "w166689681"]], [{ ...tudor, top: "parapet" }, ["w849367648", "w849367647", "w931780661"]], [hall, ["w146575301"]], [tudor, ["w148100589"]], [{ kind: "plain" }, ["w359895135"]], [tudor, ["w931833393"]]] }),
  peckwater: college({ building: "w24449069", name: "Peckwater Quadrangle", parts: [
    [{ ...georgian, pilasters: "ionic" }, ["w24449069"]], [{ ...georgian }, ["w24448698"]], [georgian, ["w24450437", "w301894833", "w301894834"]]] }),
  meadow: college({ building: "w24450278", name: "Meadow Building", parts: [[victorian, ["w24450278"]]] }),
  balliol: college({ building: "w227664176", name: "Balliol College", parts: [
    [victorian, ["w227664176", "w296615741", "w303916217", "w303916218", "w296615757", "w303916219", "w303916220", "w296615729"]], [chapel, ["w296615723"]], [{ ...hall, ...SLATE }, ["w296615727"]], [tudor, ["w49424069", "w296618260", "w296618261"]], [victorian, ["w362249442", "w303916212", "w296615763", "w296615767", "w303916213", "w296615751", "w303916214", "w303916215", "w303916216", "w296615739", "w296615748"]]] }),
  trinity: college({ building: "w296490471", name: "Trinity College", parts: [
    [georgian, ["w23184279"]], [hall, ["w296490471"]], [old, ["w296490472", "w296490473", "w296490475", "w296490476"]], [georgian, ["w23184290", "w23184300"]], [jacobean, ["w23184387"]], [jacobean, ["w23184275"]]] }),
  stjohns: college({ building: "w228363362", name: "St John's College", parts: [
    [old, ["w228363362", "w297318626", "w297318627", "w300444722", "w300444723", "w300444724", "w297318628", "w297318629"]], [hall, ["w297318625"]], [chapel, ["w90731142"]], [tudor, ["w296656204", "w296656205", "w300441412", "w300441413", "w296656206", "w296656207", "w296656208"]], [jacobean, ["w296659584", "w296659585", "w296659586", "w300449259", "w300449261", "w300449262", "w300449264", "w300449266", "w300449267"]]] }),
  wadham: college({ building: "w227519775", name: "Wadham College", parts: [
    [{ ...jacobean, top: "battlements" }, ["w227519775", "w296199326", "w296199327", "w296199318", "w296199319", "w300280493"]], [{ ...hall, ...SLATE }, ["w292739198"]], [chapel, ["w228700929"]], [jacobean, ["w296199309", "w296199313", "w65237631"]]] }),
  pembroke: college({ building: "w228236697", name: "Pembroke College", parts: [
    [tudor, ["w228236697", "w300217645", "w300217646", "w300217647", "w300217648", "w300217649", "w300217650", "w300217651", "w300217635", "w300217636"]], [georgian, ["w27583208"]], [hall, ["w300217654"]], [tudor, ["w300217637", "w300217638", "w300217639", "w300217640", "w300217641", "w300217642", "w300217643", "w300217644", "w27583229", "w300217652"]]] }),
};
await run(LIST);
