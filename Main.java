import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.LocalDate;
import java.util.*;

public class Main {
    private static final int PORT = 707;
    private static final Path WEB =
        Paths.get("web").toAbsolutePath().normalize();

    private static final VehicleManager manager =
        new VehicleManager();

    public static void main(String[] args) throws Exception {
        HttpServer server = HttpServer.create(
            new InetSocketAddress("127.0.0.1", PORT), 0
        );

        server.createContext("/", Main::handle);
        server.setExecutor(null);
        server.start();

        System.out.println("SMARTWHEEL started!");
        System.out.println("Open http://localhost:707");
    }

    private static void handle(HttpExchange ex) throws IOException {
        try {
            String path = ex.getRequestURI().getPath();
            String method = ex.getRequestMethod();

            if (path.equals("/api/vehicles")) {
                if (method.equals("GET")) {
                    sendJson(ex, 200, vehicleListJson());
                } else if (method.equals("POST")) {
                    Vehicle v = makeVehicle(readForm(ex), null);
                    manager.add(v);
                    sendJson(ex, 201, "{\"message\":\"Vehicle added\"}");
                } else {
                    sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
                }
                return;
            }

            if (path.startsWith("/api/vehicles/")) {
                String id = path.substring("/api/vehicles/".length());

                if (id.isBlank() || id.contains("/")) {
                    sendJson(ex, 400, "{\"error\":\"Invalid ID\"}");
                    return;
                }

                if (method.equals("PUT")) {
                    Vehicle v = makeVehicle(readForm(ex), id);
                    manager.update(v);
                    sendJson(ex, 200, "{\"message\":\"Vehicle updated\"}");
                } else if (method.equals("DELETE")) {
                    manager.delete(id);
                    sendJson(ex, 200, "{\"message\":\"Vehicle deleted\"}");
                } else {
                    sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
                }
                return;
            }

            if (path.equals("/api/export") && method.equals("GET")) {
                sendCsv(ex);
                return;
            }

            serveFile(ex, path);

        } catch (IllegalArgumentException e) {
            sendJson(ex, 400, "{\"error\":\"" + escape(e.getMessage()) + "\"}");
        } catch (Exception e) {
            e.printStackTrace();
            sendJson(ex, 500, "{\"error\":\"Server error\"}");
        }
    }

    private static Map<String, String> readForm(HttpExchange ex)
            throws IOException {
        String body = new String(
            ex.getRequestBody().readAllBytes(),
            StandardCharsets.UTF_8
        );

        Map<String, String> values = new HashMap<>();

        for (String pair : body.split("&")) {
            String[] parts = pair.split("=", 2);
            String key = URLDecoder.decode(parts[0], StandardCharsets.UTF_8);
            String value = parts.length > 1
                ? URLDecoder.decode(parts[1], StandardCharsets.UTF_8)
                : "";
            values.put(key, value);
        }

        return values;
    }

    private static Vehicle makeVehicle(
            Map<String, String> m, String id) {
        String type = required(m, "type");
        String brand = required(m, "brand");
        String model = required(m, "model");
        String number = required(m, "number").toUpperCase();
        String extra = required(m, "extra");
        String date = required(m, "maintenanceDate");
        String status = required(m, "status");

        int year;

        try {
            year = Integer.parseInt(required(m, "year"));
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Enter a valid year.");
        }

        if (year < 1900 || year > LocalDate.now().getYear() + 1) {
            throw new IllegalArgumentException("Enter a valid vehicle year.");
        }

        if (!date.isEmpty()) {
            try {
                LocalDate.parse(date);
            } catch (Exception e) {
                throw new IllegalArgumentException("Invalid maintenance date.");
            }
        }

        if (!type.equals("Car") &&
            !type.equals("Bike") &&
            !type.equals("Bus")) {
            throw new IllegalArgumentException("Invalid vehicle type.");
        }

        if (!status.equals("Available") &&
            !status.equals("In Service") &&
            !status.equals("Inactive")) {
            throw new IllegalArgumentException("Invalid status.");
        }

        String finalId = id == null ? UUID.randomUUID().toString() : id;

        switch (type) {
            case "Car":
                return new Car(finalId, brand, model, number,
                    year, extra, date, status);
            case "Bike":
                return new Bike(finalId, brand, model, number,
                    year, extra, date, status);
            default:
                return new Bus(finalId, brand, model, number,
                    year, extra, date, status);
        }
    }

    private static String required(Map<String, String> m, String key) {
        String value = m.getOrDefault(key, "").trim();

        if (value.isEmpty() && !key.equals("maintenanceDate")) {
            throw new IllegalArgumentException(
                "Please fill in " + key + "."
            );
        }

        return value;
    }

    private static String vehicleListJson() {
        StringBuilder out = new StringBuilder("[");
        List<Vehicle> list = manager.getAll();

        for (int i = 0; i < list.size(); i++) {
            Vehicle v = list.get(i);

            if (i > 0) out.append(",");

            out.append("{")
                .append("\"id\":\"").append(escape(v.getId())).append("\",")
                .append("\"type\":\"").append(escape(v.getType())).append("\",")
                .append("\"brand\":\"").append(escape(v.getBrand())).append("\",")
                .append("\"model\":\"").append(escape(v.getModel())).append("\",")
                .append("\"number\":\"").append(escape(v.getNumber())).append("\",")
                .append("\"year\":").append(v.getYear()).append(",")
                .append("\"extra\":\"").append(escape(v.getExtra())).append("\",")
                .append("\"maintenanceDate\":\"").append(escape(v.getMaintenanceDate())).append("\",")
                .append("\"status\":\"").append(escape(v.getStatus())).append("\"")
                .append("}");
        }

        return out.append("]").toString();
    }

    private static void sendCsv(HttpExchange ex) throws IOException {
        StringBuilder csv = new StringBuilder();
        csv.append("Type,Brand,Model,Vehicle Number,Year,Details,Maintenance Date,Status\n");

        for (Vehicle v : manager.getAll()) {
            csv.append(csvCell(v.getType())).append(",")
                .append(csvCell(v.getBrand())).append(",")
                .append(csvCell(v.getModel())).append(",")
                .append(csvCell(v.getNumber())).append(",")
                .append(v.getYear()).append(",")
                .append(csvCell(v.getExtra())).append(",")
                .append(csvCell(v.getMaintenanceDate())).append(",")
                .append(csvCell(v.getStatus())).append("\n");
        }

        byte[] bytes = csv.toString().getBytes(StandardCharsets.UTF_8);

        ex.getResponseHeaders().set(
            "Content-Type", "text/csv; charset=UTF-8"
        );
        ex.getResponseHeaders().set(
            "Content-Disposition", "attachment; filename=smartwheel-report.csv"
        );
        ex.sendResponseHeaders(200, bytes.length);

        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static String csvCell(String value) {
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }

    private static void serveFile(HttpExchange ex, String urlPath)
            throws IOException {
        if (urlPath.equals("/")) urlPath = "/index.html";

        Path file = WEB.resolve(urlPath.substring(1)).normalize();

        if (!file.startsWith(WEB) || !Files.isRegularFile(file)) {
            sendJson(ex, 404, "{\"error\":\"Page not found\"}");
            return;
        }

        String name = file.getFileName().toString().toLowerCase();
        String contentType = "application/octet-stream";

        if (name.endsWith(".html")) contentType = "text/html; charset=UTF-8";
        if (name.endsWith(".css")) contentType = "text/css; charset=UTF-8";
        if (name.endsWith(".js")) contentType = "application/javascript; charset=UTF-8";
        if (name.endsWith(".png")) contentType = "image/png";
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) contentType = "image/jpeg";
        if (name.endsWith(".svg")) contentType = "image/svg+xml";

        byte[] bytes = Files.readAllBytes(file);
        ex.getResponseHeaders().set("Content-Type", contentType);
        ex.sendResponseHeaders(200, bytes.length);

        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static void sendJson(
            HttpExchange ex, int code, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set(
            "Content-Type", "application/json; charset=UTF-8"
        );
        ex.sendResponseHeaders(code, bytes.length);

        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static String escape(String s) {
        return s.replace("\\", "\\\\")
            .replace("\"", "\\\"")
            .replace("\n", "\\n")
            .replace("\r", "\\r");
    }
}