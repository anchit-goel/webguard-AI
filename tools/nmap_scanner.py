
import json
import shutil
import subprocess
import xml.etree.ElementTree as ET
import ipaddress


def scan_target(target, port=3000):
    result = {
        "target": target,
        "status": "failed",
        "hosts": [],
        "error": None
    }

    # Restrict this starter tool to loopback addresses.
    try:
        ip = ipaddress.ip_address(target)
        if not ip.is_loopback:
            result["error"] = "Only loopback IP addresses are allowed."
            return result
    except ValueError:
        result["error"] = "Enter a loopback IP address, such as 127.0.0.1."
        return result

    if type(port) is not int or not 1 <= port <= 65535:
        result["error"] = "Port must be an integer between 1 and 65535."
        return result

    nmap_path = shutil.which("nmap")

    if not nmap_path:
        result["error"] = "Nmap was not found in PATH."
        return result

    try:
        process = subprocess.run(
            [
                nmap_path,
                "-sT",
                "-sV",
                "-T3",
                "-p", str(port),
                "-oX", "-",
                target
            ],
            capture_output=True,
            text=True,
            timeout=120,
            check=False
        )

        if process.returncode != 0:
            result["error"] = process.stderr.strip() or "Nmap scan failed."
            return result

        root = ET.fromstring(process.stdout)

        for host in root.findall("host"):
            host_data = {
                "addresses": [],
                "status": "unknown",
                "ports": []
            }

            status = host.find("status")
            if status is not None:
                host_data["status"] = status.get("state", "unknown")

            for address in host.findall("address"):
                host_data["addresses"].append({
                    "address": address.get("addr"),
                    "type": address.get("addrtype")
                })

            for port in host.findall("./ports/port"):
                state = port.find("state")
                service = port.find("service")

                host_data["ports"].append({
                    "port": int(port.get("portid")),
                    "protocol": port.get("protocol"),
                    "state": state.get("state") if state is not None else "unknown",
                    "service": service.get("name") if service is not None else None,
                    "service_method": service.get("method") if service is not None else None,
                    "product": service.get("product") if service is not None else None,
                    "version": service.get("version") if service is not None else None
                })

            host_data["ports"].sort(key=lambda item: item["port"])
            result["hosts"].append(host_data)

        result["status"] = "completed"

    except subprocess.TimeoutExpired:
        result["error"] = "Nmap scan timed out."
    except ET.ParseError:
        result["error"] = "Could not parse Nmap XML output."
    except OSError as error:
        result["error"] = str(error)

    return result


if __name__ == "__main__":
    target = "127.0.0.1"
    print(json.dumps(scan_target(target), indent=4))
