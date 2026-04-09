#include <iostream>
#include <string>
#include <vector>
#include <unordered_map>
#include <unordered_set>
#include <fstream>
#include <sstream>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <thread>

#include <sys/socket.h>
#include <netinet/in.h>
#include <unistd.h>
#include <arpa/inet.h>

#define SOCKET int
#define INVALID_SOCKET -1
#define SOCKET_ERROR -1
#define closesocket close

struct Edge {
    std::string from;
    std::string to;
};

struct Node {
    std::string id;
    std::string name;
    double cost;
    double production;
    std::vector<std::string> deps;
};

std::vector<Node> g_nodes = {
    {"A", "Genesis Core", 0, 1.0, {}},
    {"B", "Neural Lattice", 15, 2.5, {"A"}},
    {"C", "Void Resonator", 20, 3.0, {"A"}},
    {"D", "Quantum Nexus", 50, 6.0, {"B", "C"}},
    {"E", "Dark Matter Engine", 35, 4.5, {"B"}},
    {"F", "Entropy Cascade", 80, 10.0, {"D", "E"}},
    {"G", "Singularity", 150, 25.0, {"F", "D"}}
};

std::vector<Edge> g_edges = {
    {"A", "B"}, {"A", "C"}, {"B", "D"}, {"C", "D"},
    {"B", "E"}, {"D", "F"}, {"E", "F"}, {"F", "G"}, {"D", "G"}
};

// --- DAG DYNAMIC PROGRAMMING & TOPOLOGICAL SORT MODULE ---

int get_node_index(const std::string& id) {
    for (size_t i = 0; i < g_nodes.size(); i++) {
        if (g_nodes[i].id == id) return i;
    }
    return -1;
}

// DPState maps natively onto state subsets evaluated during DAG topological iterations
struct DPState {
    double min_time;
    int prev_mask;
    int node_unlocked;
    
    DPState() : min_time(1e12), prev_mask(-1), node_unlocked(-1) {}
};

// Executes the Dynamic Programming algorithm using precise bitmask DP traversal matching topological rulesets.
std::string build_optimal_path_json() {
    int N = g_nodes.size();
    int num_states = 1 << N;
    std::vector<DPState> dp(num_states);
    
    int start_mask = 0;
    dp[start_mask].min_time = 0.0;
    
    // Bottom-Up Dynamic Programming: iterate through subset masks corresponding to nodes unlocked so far
    for (int mask = 0; mask < num_states; mask++) {
        if (dp[mask].min_time >= 1e11) continue;
        
        double current_production = 0;
        for (int i = 0; i < N; i++) {
            if ((mask & (1 << i)) != 0) {
                current_production += g_nodes[i].production;
            }
        }
        
        for (int i = 0; i < N; i++) {
            if ((mask & (1 << i)) == 0) {
                // Topological Verification inside DP constraints
                bool deps_met = true;
                for (const auto& dep_id : g_nodes[i].deps) {
                    int dep_idx = get_node_index(dep_id);
                    if ((mask & (1 << dep_idx)) == 0) {
                        deps_met = false;
                        break;
                    }
                }
                
                if (deps_met) {
                    double wait_time = 0;
                    if (g_nodes[i].cost > 0) {
                        if (current_production > 0) {
                            wait_time = g_nodes[i].cost / current_production;
                        } else {
                            wait_time = 1e12; // Unreachable without preceding production
                        }
                    }
                    
                    double new_time = dp[mask].min_time + wait_time;
                    int next_mask = mask | (1 << i);
                    
                    // Core DP minimum evaluation and path linking logic
                    if (new_time < dp[next_mask].min_time) {
                        dp[next_mask].min_time = new_time;
                        dp[next_mask].prev_mask = mask;
                        dp[next_mask].node_unlocked = i;
                    }
                }
            }
        }
    }
    
    int final_mask = (1 << N) - 1;
    if (dp[final_mask].min_time >= 1e11) {
        return "{\"path\":[],\"timeline\":[],\"totalTime\":-1}";
    }
    
    std::vector<int> path_indices;
    int curr_mask = final_mask;
    while (curr_mask != 0) {
        int unlocked = dp[curr_mask].node_unlocked;
        path_indices.push_back(unlocked);
        curr_mask = dp[curr_mask].prev_mask;
    }
    std::reverse(path_indices.begin(), path_indices.end());
    
    std::ostringstream ss;
    ss << "{\"path\":[";
    for(size_t i=0; i<path_indices.size(); i++) {
        ss << "\"" << g_nodes[path_indices[i]].id << "\"";
        if(i < path_indices.size() - 1) ss << ",";
    }
    ss << "],\"timeline\":[";
    
    double cumulativeTime = 0;
    double cumulativeProd = 0;
    
    for (size_t i=0; i<path_indices.size(); i++) {
        int idx = path_indices[i];
        double waitTime = 0;
        if (g_nodes[idx].cost > 0) {
            waitTime = (cumulativeProd > 0) ? (g_nodes[idx].cost / cumulativeProd) : 1e9;
        }
        cumulativeTime += waitTime;
        cumulativeProd += g_nodes[idx].production;
        
        ss << "{\"id\":\"" << g_nodes[idx].id << "\",\"waitTime\":" 
           << (std::round(waitTime * 10.0)/10.0) << ",\"cumulativeTime\":" 
           << (std::round(cumulativeTime * 10.0)/10.0) << "}";
        if(i < path_indices.size() - 1) ss << ",";
    }
    ss << "],\"totalTime\":" << (std::round(dp[final_mask].min_time * 10.0)/10.0) << "}";
    
    return ss.str();
}

// --- NATIVE STRING/JSON PARSERS EXPLICITLY ELIMINATING EXTERNAL DEPENDENCIES ---

std::string extract_json_string(const std::string& json, const std::string& key) {
    auto pos = json.find("\"" + key + "\"");
    if (pos == std::string::npos) return "";
    pos = json.find(":", pos);
    if (pos == std::string::npos) return "";
    auto start = json.find("\"", pos);
    if (start == std::string::npos) return "";
    auto end = json.find("\"", start + 1);
    if (end == std::string::npos) return "";
    return json.substr(start + 1, end - start - 1);
}

double extract_json_double(const std::string& json, const std::string& key) {
    auto pos = json.find("\"" + key + "\"");
    if (pos == std::string::npos) return 0.0;
    pos = json.find(":", pos);
    if (pos == std::string::npos) return 0.0;
    auto start = json.find_first_of("0123456789.-", pos);
    if (start == std::string::npos) return 0.0;
    auto end = json.find_first_not_of("0123456789.- \r\n,}", start);
    if (end == std::string::npos) end = json.length();
    return std::stod(json.substr(start, end - start));
}

std::vector<std::string> extract_json_string_array(const std::string& json, const std::string& key) {
    std::vector<std::string> res;
    auto pos = json.find("\"" + key + "\"");
    if (pos == std::string::npos) return res;
    pos = json.find(":", pos);
    if (pos == std::string::npos) return res;
    auto start = json.find("[", pos);
    if (start == std::string::npos) return res;
    auto end = json.find("]", start);
    if (end == std::string::npos) return res;
    std::string arr = json.substr(start + 1, end - start - 1);
    size_t cur = 0;
    while ((cur = arr.find("\"", cur)) != std::string::npos) {
        auto next = arr.find("\"", cur + 1);
        if (next == std::string::npos) break;
        res.push_back(arr.substr(cur + 1, next - cur - 1));
        cur = next + 1;
    }
    return res;
}


// --- RAW LOW-LEVEL C++ WEB SERVER ON POSIX SOCKETS (LINUX NATIVE WSL) ---

void handle_client(SOCKET client) {
    char buffer[4096];
    int bytes = recv(client, buffer, sizeof(buffer) - 1, 0);
    if (bytes <= 0) { closesocket(client); return; }
    buffer[bytes] = '\0';
    std::string request(buffer);

    auto method_end = request.find(' ');
    auto path_end = request.find(' ', method_end + 1);
    if (method_end == std::string::npos || path_end == std::string::npos) { closesocket(client); return; }
    
    std::string method = request.substr(0, method_end);
    std::string path = request.substr(method_end + 1, path_end - method_end - 1);

    std::string body = "";
    auto header_end = request.find("\r\n\r\n");
    if (header_end != std::string::npos) {
        body = request.substr(header_end + 4);
        auto cl_pos = request.find("Content-Length:");
        if (cl_pos != std::string::npos) {
            int cl = std::stoi(request.substr(cl_pos + 15));
            while (body.length() < cl) {
                bytes = recv(client, buffer, sizeof(buffer) - 1, 0);
                if (bytes <= 0) break;
                buffer[bytes] = '\0';
                body += buffer;
            }
        }
    }

    std::string response = "HTTP/1.1 200 OK\r\n";
    std::string content_type = "text/plain";
    std::string res_body = "";

    if (method == "GET" && path.find("/api/optimal-path") != std::string::npos) {
        content_type = "application/json";
        res_body = build_optimal_path_json();
    }
    else if (method == "POST" && path.find("/api/validate") != std::string::npos) {
        content_type = "application/json";
        std::string nodeId = extract_json_string(body, "nodeId");
        std::vector<std::string> unlocked = extract_json_string_array(body, "unlocked");
        std::unordered_set<std::string> unlockedSet(unlocked.begin(), unlocked.end());

        auto it = std::find_if(g_nodes.begin(), g_nodes.end(), [&](const Node& n){return n.id == nodeId;});
        if (it == g_nodes.end()) {
            res_body = "{\"valid\":false,\"reason\":\"Node not found\"}";
        } else {
            std::vector<std::string> unmet;
            for (const auto& d : it->deps) {
                if (unlockedSet.find(d) == unlockedSet.end()) unmet.push_back(d);
            }
            if (unmet.empty()) {
                res_body = "{\"valid\":true,\"unmet\":[]}";
            } else {
                std::string unmet_str = "";
                for(size_t i=0; i<unmet.size(); i++){ unmet_str += "\"" + unmet[i] + "\""; if(i<unmet.size()-1) unmet_str += ","; }
                res_body = "{\"valid\":false,\"unmet\":[" + unmet_str + "],\"reason\":\"Missing dependencies\"}";
            }
        }
    }
    else if (method == "POST" && path.find("/api/unlock") != std::string::npos) {
        content_type = "application/json";
        std::string nodeId = extract_json_string(body, "nodeId");
        double currentEntropy = extract_json_double(body, "currentEntropy");
        
        auto it = std::find_if(g_nodes.begin(), g_nodes.end(), [&](const Node& n){return n.id == nodeId;});
        if (it == g_nodes.end()) {
            res_body = "{\"success\":false,\"reason\":\"Node not found\"}";
        } else if (currentEntropy < it->cost) {
            res_body = "{\"success\":false,\"reason\":\"Insufficient entropy\"}";
        } else {
            std::ostringstream ss;
            ss << "{\"success\":true,\"newEntropy\":" << (currentEntropy - it->cost) 
               << ",\"productionGained\":" << it->production << "}";
            res_body = ss.str();
        }
    }
    else if (method == "GET") {
        if (path == "/") path = "/index.html";
        std::ifstream file("." + path, std::ios::binary);
        if (file) {
            std::stringstream ss;
            ss << file.rdbuf();
            res_body = ss.str();
            if (path.find(".html") != std::string::npos) content_type = "text/html";
            else if (path.find(".js") != std::string::npos) content_type = "application/javascript";
            else if (path.find(".css") != std::string::npos) content_type = "text/css";
            else if (path.find(".jpg") != std::string::npos) content_type = "image/jpeg";
        } else {
            response = "HTTP/1.1 404 Not Found\r\n";
            res_body = "Not found";
        }
    }
    else {
        response = "HTTP/1.1 405 Method Not Allowed\r\n";
        res_body = "Action refused";
    }

    std::string header = response + "Content-Type: " + content_type + "\r\nConnection: close\r\nContent-Length: " + std::to_string(res_body.length()) + "\r\nAccess-Control-Allow-Origin: *\r\n\r\n";
    send(client, header.c_str(), header.length(), 0);
    send(client, res_body.c_str(), res_body.length(), 0);
    closesocket(client);
}

int main() {
    SOCKET server_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (server_fd == INVALID_SOCKET) {
        std::cerr << "Failed to create socket." << std::endl;
        return 1;
    }

    int opt = 1;
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in address;
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = INADDR_ANY;
    address.sin_port = htons(8080);

    if (bind(server_fd, (struct sockaddr *)&address, sizeof(address)) < 0) {
        std::cerr << "Bind failed." << std::endl;
        return 1;
    }

    if (listen(server_fd, 10) < 0) {
        std::cerr << "Listen failed." << std::endl;
        return 1;
    }

    std::cout << "[DAG/DP Optimized] Raw C++ Server running on http://127.0.0.1:8080" << std::endl;

    while (true) {
        SOCKET client_socket = accept(server_fd, nullptr, nullptr);
        if (client_socket != INVALID_SOCKET) {
            std::thread(handle_client, client_socket).detach();
        }
    }

    return 0;
}
