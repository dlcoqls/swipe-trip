const SERVICE_KEY = "Wlr66KdoQ+cEgz6Pd74OhzjUSkn7rRWcg4Gzup6tNHVkuanddlUaafbUG88xCkZ/mmTio2Y3gduaOZhWO/sKKQ==";

const API_URL =
    "https://apis.data.go.kr/B551011/KorService2/areaBasedList2";

const $ = id => document.getElementById(id);

function readStorage(key) {
    try {
        return JSON.parse(localStorage.getItem(key)) || [];
    } catch {
        return [];
    }
}

let places = [];
let currentIndex = 0;
let matches = readStorage("swipeTripMatches");
let trip = readStorage("swipeTripCourse");
let history = [];
let busy = false;
let requestId = 0;
let toastTimer;

function save() {
    localStorage.setItem(
        "swipeTripMatches", JSON.stringify(matches)
    );
    localStorage.setItem(
        "swipeTripCourse", JSON.stringify(trip)
    );
    $("matchCount").textContent = matches.length;
}

function toast(message) {
    $("toast").textContent = message;
    $("toast").classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        $("toast").classList.remove("show");
    }, 2200);
}

// TourAPI 관광정보 조회
async function loadPlaces() {
    const id = ++requestId;

    busy = true;
    places = [];
    history = [];
    currentIndex = 0;

    $("travelCard").hidden = true;
    $("status").hidden = false;
    $("status").textContent = "새로운 여행지를 찾고 있어요...";
    updateButtons();

    const params = new URLSearchParams({
        serviceKey: SERVICE_KEY,
        MobileOS: "ETC",
        MobileApp: "SwipeTrip",
        _type: "json",
        numOfRows: "100",
        pageNo: "1",
        arrange: "O",
        contentTypeId: "12"
    });

    const region = $("region").value;

    if (region) {
        params.set("areaCode", region);
    }

    try {
        const response = await fetch(`${API_URL}?${params}`);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        const header = data.response?.header;

        if (header?.resultCode !== "0000") {
            throw new Error(
                header?.resultMsg || "API 응답 오류"
            );
        }

        if (id !== requestId) return;

        const items = data.response?.body?.items?.item || [];
        const list = Array.isArray(items) ? items : [items];

        places = list.filter(item =>
            item.firstimage && item.contentid
        ).map(item => ({
            id: String(item.contentid),
            title: item.title,
            address: item.addr1 || "주소 정보 없음",
            image: item.firstimage.replace(
                /^http:/i, "https:"
            )
        }));

        // 관광지 순서 무작위 섞기
        for (let i = places.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));

            [places[i], places[j]] =
                [places[j], places[i]];
        }

        busy = false;
        renderCard();

    } catch (error) {
        if (id !== requestId) return;

        console.error("TourAPI 오류:", error);

        $("status").textContent =
            "관광정보 조회 실패: " + error.message;

        busy = false;
        updateButtons();
    }
}

// 관광지 카드 표시
function renderCard() {
    const card = $("travelCard");
    const place = places[currentIndex];

    card.style.transition = "none";
    card.style.transform = "";
    card.style.opacity = "1";
    $("swipeLabel").style.opacity = "0";

    if (!place) {
        card.hidden = true;
        $("status").hidden = false;
        $("status").textContent =
            "더 이상 표시할 여행지가 없어요. 다른 지역을 선택해 보세요.";

        updateButtons();
        return;
    }

    $("travelImage").src = place.image;
    $("travelImage").alt = place.title;
    $("travelTitle").textContent = place.title;
    $("travelAddress").textContent = "📍 " + place.address;

    $("travelNumber").textContent =
        `DESTINATION ${String(currentIndex + 1).padStart(2, "0")} / ${places.length}`;

    $("status").hidden = true;
    card.hidden = false;

    requestAnimationFrame(() => {
        card.style.transition = "";
    });

    updateButtons();
}

function updateButtons() {
    const disabled = busy || !places[currentIndex];

    $("passBtn").disabled = disabled;
    $("likeBtn").disabled = disabled;
    $("undoBtn").disabled = busy || history.length === 0;
}

// LIKE 또는 PASS 처리
function swipe(liked) {
    if (busy || !places[currentIndex]) return;

    busy = true;
    updateButtons();

    const place = places[currentIndex];
    const id = requestId;

    const alreadyMatched = matches.some(
        item => item.id === place.id
    );

    const added = liked && !alreadyMatched;

    history.push({
        index: currentIndex,
        added: added,
        placeId: place.id
    });

    if (added) {
        matches.push(place);
        save();
    }

    const card = $("travelCard");
    const label = $("swipeLabel");

    label.textContent = liked ? "LIKE" : "PASS";
    label.style.color = liked ? "#68e6a5" : "#ff627b";
    label.style.opacity = "1";

    card.style.transition =
        "transform 0.28s ease, opacity 0.28s ease";

    card.style.transform = liked
        ? "translateX(130%) rotate(20deg)"
        : "translateX(-130%) rotate(-20deg)";

    card.style.opacity = "0";

    setTimeout(() => {
        if (id !== requestId) return;

        currentIndex++;
        busy = false;

        renderCard();
        renderMatches();

        if (added) {
            showMatch(place);
        } else if (liked) {
            toast("이미 매칭된 여행지입니다.");
        }
    }, 280);
}

// 이전 선택 되돌리기
function undo() {
    if (busy || !history.length) return;

    const previous = history.pop();

    currentIndex = previous.index;

    if (previous.added) {
        matches = matches.filter(
            item => item.id !== previous.placeId
        );

        trip = trip.filter(
            item => item.id !== previous.placeId
        );
    }

    save();
    renderCard();
    renderMatches();
    renderTrip();

    toast("이전 여행지로 돌아왔어요.");
}

// 매칭 팝업
function showMatch(place) {
    $("matchImage").src = place.image;
    $("matchTitle").textContent = place.title;
    $("matchModal").showModal();
}

$("continueBtn").addEventListener("click", () => {
    $("matchModal").close();
});

// 마우스 및 터치 스와이프
const card = $("travelCard");

let startX = 0;
let distance = 0;
let dragging = false;

card.addEventListener("pointerdown", event => {
    if (busy || event.button !== 0) return;

    dragging = true;
    startX = event.clientX;
    distance = 0;

    card.setPointerCapture(event.pointerId);
    card.style.transition = "none";
});

card.addEventListener("pointermove", event => {
    if (!dragging) return;

    distance = event.clientX - startX;

    card.style.transform =
        `translateX(${distance}px) rotate(${distance / 15}deg)`;

    const label = $("swipeLabel");

    label.textContent = distance > 0 ? "LIKE" : "PASS";
    label.style.color =
        distance > 0 ? "#68e6a5" : "#ff627b";

    label.style.opacity =
        Math.min(Math.abs(distance) / 100, 1);
});

card.addEventListener("pointerup", () => {
    if (!dragging) return;

    dragging = false;
    card.style.transition = "";

    if (distance > 90) {
        swipe(true);
    } else if (distance < -90) {
        swipe(false);
    } else {
        card.style.transform = "";
        $("swipeLabel").style.opacity = "0";
    }
});

card.addEventListener("pointercancel", () => {
    dragging = false;
    card.style.transition = "";
    card.style.transform = "";
    $("swipeLabel").style.opacity = "0";
});

// HTML 요소 생성
function element(tag, className, text) {
    const node = document.createElement(tag);

    if (className) node.className = className;
    if (text) node.textContent = text;

    return node;
}

// 매칭된 여행지 목록
function renderMatches() {
    const container = $("matchList");

    container.replaceChildren();

    if (!matches.length) {
        container.append(
            element(
                "p", "empty",
                "아직 매칭된 여행지가 없어요. 마음에 드는 곳을 찾아보세요!"
            )
        );
        return;
    }

    matches.forEach(place => {
        const item = element("article", "match-item");

        const img = element("img");
        img.src = place.image;
        img.alt = place.title;
        img.loading = "lazy";

        const info = element("div", "match-info");

        info.append(
            element("h3", "", place.title),
            element("p", "", place.address)
        );

        const buttons = element("div", "match-buttons");

        const add = element("button", "", "+ 코스 담기");

        add.addEventListener("click", () => {
            addTrip(place);
        });

        const map = element("a", "map-link", "카카오맵");

        map.href = "https://map.kakao.com/link/search/" +
            encodeURIComponent(
                place.title + " " + place.address
            );

        map.target = "_blank";
        map.rel = "noopener noreferrer";

        const remove = element("button", "", "삭제");

        remove.addEventListener("click", () => {
            matches = matches.filter(
                p => p.id !== place.id
            );

            trip = trip.filter(
                p => p.id !== place.id
            );

            save();
            renderMatches();
            renderTrip();
        });

        buttons.append(add, map, remove);
        info.append(buttons);
        item.append(img, info);
        container.append(item);
    });
}

// 여행 코스에 추가
function addTrip(place) {
    if (trip.some(item => item.id === place.id)) {
        toast("이미 코스에 담긴 여행지예요.");
        return;
    }

    trip.push(place);

    save();
    renderTrip();

    toast("나만의 여행 코스에 추가했어요!");
}

// 여행 코스 출력
function renderTrip() {
    const container = $("tripList");

    container.replaceChildren();

    if (!trip.length) {
        container.append(
            element(
                "p", "empty",
                "Matches에서 마음에 드는 여행지를 코스에 담아보세요."
            )
        );
    }

    trip.forEach((place, index) => {
        const item = element("div", "trip-item");

        const number = element(
            "span", "trip-number",
            String(index + 1).padStart(2, "0")
        );

        const img = element("img");
        img.src = place.image;
        img.alt = place.title;

        const title = element("strong", "", place.title);

        const up = element("button", "", "↑");
        up.setAttribute("aria-label", "순서 올리기");
        up.disabled = index === 0;

        up.addEventListener("click", () => {
            if (index === 0) return;

            [trip[index - 1], trip[index]] =
                [trip[index], trip[index - 1]];

            save();
            renderTrip();
        });

        const remove = element("button", "", "×");
        remove.setAttribute("aria-label", "코스에서 삭제");

        remove.addEventListener("click", () => {
            trip.splice(index, 1);
            save();
            renderTrip();
        });

        item.append(number, img, title, up, remove);
        container.append(item);
    });

    $("copyBtn").disabled = !trip.length;
    $("clearBtn").disabled = !trip.length;
}

// 여행 코스 복사
$("copyBtn").addEventListener("click", async () => {
    const text = "♥ Swipe Trip — 나만의 여행 코스\n\n" +
        trip.map((place, index) =>
            `${index + 1}. ${place.title}\n${place.address}`
        ).join("\n\n");

    try {
        await navigator.clipboard.writeText(text);
        toast("여행 코스가 복사되었어요!");
    } catch {
        window.prompt("아래 여행 코스를 복사하세요.", text);
    }
});

$("clearBtn").addEventListener("click", () => {
    if (!confirm("여행 코스를 초기화할까요?")) return;

    trip = [];
    save();
    renderTrip();
});

// 탭 전환
document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach(button => {
            button.classList.toggle("active", button === tab);
        });

        document.querySelectorAll(".panel").forEach(panel => {
            panel.hidden = panel.id !== tab.dataset.tab;
        });

        renderMatches();
        renderTrip();
    });
});

// 버튼 이벤트
$("passBtn").addEventListener("click", () => swipe(false));
$("likeBtn").addEventListener("click", () => swipe(true));
$("undoBtn").addEventListener("click", undo);
$("region").addEventListener("change", loadPlaces);

// 키보드 조작 지원
document.addEventListener("keydown", event => {
    if (
        $("discover").hidden ||
        $("matchModal").open ||
        event.target.tagName === "SELECT" ||
        event.target.tagName === "BUTTON"
    ) return;

    if (event.key === "ArrowLeft") swipe(false);
    if (event.key === "ArrowRight") swipe(true);
});

// 초기 실행
save();
renderMatches();
renderTrip();
loadPlaces();